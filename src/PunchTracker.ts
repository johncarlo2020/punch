import { AngleMath } from "./utils/angles";
import { Math2D } from "./utils/math";
import { PunchClassifier } from "./PunchClassifier";
import { PoseHistory } from "./PoseHistory";
import { VelocityFilter, type VelocityFrame } from "./VelocityFilter";
import type {
  ActivePunch,
  MovementDirection,
  PoseDebugState,
  PoseFrame,
  PunchEvent,
  PunchHand,
  PunchState,
  PunchTrackerFrameResult,
  WristSample,
} from "./types";

interface TrackerConfig {
  velocityThreshold: number;
  returnVelocityThreshold: number;
  slowdownVelocityThreshold: number;
  distanceDeltaThreshold: number;
  shoulderDistanceThreshold: number;
  wristReturnThreshold: number;
  extensionReferenceDistance: number;
  extensionThreshold: number;
  minimumExtensionThreshold: number;
  elbowAngleThreshold: number;
  minimumShoulderWidth: number;
}

interface HandTrackerState {
  hand: PunchHand;
  state: PunchState;
  filter: VelocityFilter;
  frame: VelocityFrame;
  trail: WristSample[];
  previousDistanceFromShoulder: number;
  previousElbowAngle: number;
  countedThisCycle: boolean;
  lastType: ActivePunch["type"];
  extension: number;
  distanceFromShoulder: number;
  direction: MovementDirection;
  previousWristZ: number;
  depthVelocity: number;
  peakExtension: number;
}

interface SmoothedJoint {
  x: number;
  y: number;
  z: number;
}

export class PunchTracker {
  private readonly classifier = new PunchClassifier();

  private readonly poseHistory = new PoseHistory(10);

  private readonly config: TrackerConfig = {
    velocityThreshold: 0.016,
    returnVelocityThreshold: -0.007,
    slowdownVelocityThreshold: 0.0035,
    distanceDeltaThreshold: 0.006,
    shoulderDistanceThreshold: 0.34,
    wristReturnThreshold: 0.22,
    extensionReferenceDistance: 1.15,
    extensionThreshold: 0.6,
    minimumExtensionThreshold: 0.42,
    elbowAngleThreshold: 125,
    minimumShoulderWidth: 0.12,
  };

  private readonly leftState: HandTrackerState = this.createHandState("left");

  private readonly rightState: HandTrackerState = this.createHandState("right");

  private punchCount = 0;

  private shoulderRotationDelta = 0;

  private lastPunch: PunchEvent | null = null;

  private readonly debugState: PoseDebugState = {
    leftVelocity: { x: 0, y: 0 },
    rightVelocity: { x: 0, y: 0 },
    leftTrail: this.leftState.trail,
    rightTrail: this.rightState.trail,
    shoulderRotationDelta: 0,
    leftElbowAngle: 0,
    rightElbowAngle: 0,
    leftDistanceFromShoulder: 0,
    rightDistanceFromShoulder: 0,
    leftDirection: "STILL",
    rightDirection: "STILL",
  };

  private readonly frameResult: PunchTrackerFrameResult = {
    count: 0,
    activePunch: null,
    lastPunch: null,
    debug: this.debugState,
  };

  public update(frame: PoseFrame): PunchTrackerFrameResult {
    this.poseHistory.push(frame);
    const recentFrames = this.poseHistory.recent(4);

    const latestFrame = recentFrames.length > 0 ? recentFrames[recentFrames.length - 1] : frame;
    const shoulderSpan = this.computeShoulderSpan(latestFrame);
    const shoulderSpanBaseline = this.computeShoulderSpan(recentFrames[0] ?? frame);
    this.shoulderRotationDelta = shoulderSpan - shoulderSpanBaseline;

    this.updateHand(frame, this.leftState, recentFrames);
    this.updateHand(frame, this.rightState, recentFrames);

    this.debugState.shoulderRotationDelta = this.shoulderRotationDelta;
    this.debugState.leftVelocity.x = this.leftState.frame.velocity.x;
    this.debugState.leftVelocity.y = this.leftState.frame.velocity.y;
    this.debugState.rightVelocity.x = this.rightState.frame.velocity.x;
    this.debugState.rightVelocity.y = this.rightState.frame.velocity.y;
    this.debugState.leftElbowAngle = this.leftState.previousElbowAngle;
    this.debugState.rightElbowAngle = this.rightState.previousElbowAngle;
    this.debugState.leftDistanceFromShoulder = this.leftState.distanceFromShoulder;
    this.debugState.rightDistanceFromShoulder = this.rightState.distanceFromShoulder;
    this.debugState.leftDirection = this.leftState.direction;
    this.debugState.rightDirection = this.rightState.direction;

    this.frameResult.count = this.punchCount;
    this.frameResult.lastPunch = this.lastPunch;
    this.frameResult.activePunch = this.selectActivePunch();
    return this.frameResult;
  }

  public hold(): PunchTrackerFrameResult {
    // Keep the current cycle alive through a brief landmark confidence dip.
    // Resetting here made a fast punch disappear between two valid frames.
    this.frameResult.lastPunch = this.lastPunch;
    this.frameResult.activePunch = this.selectActivePunch();
    this.debugState.leftElbowAngle = this.leftState.previousElbowAngle;
    this.debugState.rightElbowAngle = this.rightState.previousElbowAngle;
    this.debugState.leftDistanceFromShoulder = this.leftState.distanceFromShoulder;
    this.debugState.rightDistanceFromShoulder = this.rightState.distanceFromShoulder;
    this.frameResult.count = this.punchCount;
    return this.frameResult;
  }

  private createHandState(hand: PunchHand): HandTrackerState {
    return {
      hand,
      state: "IDLE",
      filter: new VelocityFilter(5),
      frame: {
        point: { x: 0, y: 0, timestampMs: 0 },
        velocity: { x: 0, y: 0 },
      },
      trail: [],
      previousDistanceFromShoulder: 0,
      previousElbowAngle: 0,
      countedThisCycle: false,
      lastType: hand === "left" ? "jab" : "cross",
      extension: 0,
      distanceFromShoulder: 0,
      direction: "STILL",
      previousWristZ: 0,
      depthVelocity: 0,
      peakExtension: 0,
    };
  }

  // The state machine ensures one count per extension/retraction cycle even when the wrist oscillates.
  private updateHand(frame: PoseFrame, handState: HandTrackerState, recentFrames: PoseFrame[]): void {
    const smoothingWindow = recentFrames.slice(-3);
    const wrist = this.averageJoint(smoothingWindow, handState.hand, "wrist");
    const elbow = this.averageJoint(smoothingWindow, handState.hand, "elbow");
    const shoulder = this.averageJoint(smoothingWindow, handState.hand, "shoulder");
    const shoulderWidth = this.computeAverageShoulderWidth(smoothingWindow);

    handState.filter.update(wrist.x, wrist.y, frame.timestampMs, handState.frame);
    handState.filter.fillTrail(handState.trail);

    const elbowAngle = AngleMath.angleAtJoint(shoulder, elbow, wrist);
    const elbowOpeningDelta = elbowAngle - handState.previousElbowAngle;
    handState.previousElbowAngle = elbowAngle;

    // Wrist depth change helps separate hooks from straight punches using only pose landmarks.
    handState.depthVelocity = wrist.z - handState.previousWristZ;
    handState.previousWristZ = wrist.z;

    const distanceFromShoulder = Math2D.distance(wrist, shoulder) / shoulderWidth;
    const distanceDelta = distanceFromShoulder - handState.previousDistanceFromShoulder;
    handState.previousDistanceFromShoulder = distanceFromShoulder;
    handState.distanceFromShoulder = distanceFromShoulder;
    handState.extension = Math2D.clamp(distanceFromShoulder / this.config.extensionReferenceDistance, 0, 1);
    handState.peakExtension = Math.max(handState.peakExtension, handState.extension);

    const horizontalVelocity = handState.frame.velocity.x / shoulderWidth;
    const motionSpeed = Math.hypot(handState.frame.velocity.x, handState.frame.velocity.y) / shoulderWidth;
    handState.direction = this.resolveDirection(horizontalVelocity);

    // Distance from the shoulder is stance- and camera-independent. The arm can
    // move left or right on screen depending on the user's stance and mirroring.
    const movingOutFast =
      distanceDelta > this.config.distanceDeltaThreshold && motionSpeed >= this.config.velocityThreshold * 0.5;
    const movingBack = distanceDelta < -this.config.distanceDeltaThreshold;
    const slowingDown = distanceDelta <= this.config.slowdownVelocityThreshold;
    const elbowOpening = elbowOpeningDelta > 0.2;
    const elbowExtended = elbowAngle >= this.config.elbowAngleThreshold;
    const movedAwayFromShoulder = distanceFromShoulder >= this.config.shoulderDistanceThreshold;
    const nearShoulder = distanceFromShoulder <= this.config.wristReturnThreshold;
    const hasEnoughExtension = handState.extension >= this.config.extensionThreshold;
    const hasPartialExtensionPeak = handState.peakExtension >= this.config.minimumExtensionThreshold;

    switch (handState.state) {
      case "IDLE": {
        handState.countedThisCycle = false;
        handState.peakExtension = handState.extension;

        if (movingOutFast && (elbowOpening || elbowExtended) && movedAwayFromShoulder) {
          handState.state = "START";
          handState.lastType = this.classifier.classify({
            hand: handState.hand,
            horizontalVelocity,
            depthVelocity: handState.depthVelocity,
            shoulderRotationDelta: this.shoulderRotationDelta,
            elbowAngle,
          });
        }
        break;
      }

      case "START": {
        if (movingOutFast || handState.extension > this.config.minimumExtensionThreshold * 0.75) {
          handState.state = "EXTENDING";
        } else if (!movedAwayFromShoulder) {
          handState.state = "IDLE";
        }
        break;
      }

      case "EXTENDING": {
        if (hasEnoughExtension || (hasPartialExtensionPeak && elbowExtended && slowingDown)) {
          handState.state = "FULL_EXTENSION";
        } else if (movingBack || distanceDelta < -this.config.distanceDeltaThreshold) {
          handState.state = "RETRACTING";
        }
        break;
      }

      case "FULL_EXTENSION": {
        if (!handState.countedThisCycle) {
          handState.countedThisCycle = true;
          this.punchCount += 1;
          this.lastPunch = {
            hand: handState.hand,
            type: handState.lastType,
            timestampMs: frame.timestampMs,
            confidence: this.computeConfidence(frame.confidence, handState.extension, motionSpeed),
          };
        }

        if (movingBack || distanceDelta < -this.config.distanceDeltaThreshold) {
          handState.state = "RETRACTING";
        }
        break;
      }

      case "RETRACTING": {
        if (nearShoulder) {
          handState.state = "IDLE";
          handState.extension = 0;
          handState.peakExtension = 0;
        }
        break;
      }
    }
  }

  private resolveDirection(velocityX: number): MovementDirection {
    if (velocityX >= this.config.velocityThreshold) {
      return "RIGHT";
    }

    if (velocityX <= this.config.returnVelocityThreshold) {
      return "LEFT";
    }

    return "STILL";
  }

  private computeConfidence(poseConfidence: number, extension: number, speed: number): number {
    const speedScore = Math2D.clamp(speed / 0.05, 0, 1);
    return Math2D.clamp((poseConfidence * 0.5) + (extension * 0.3) + (speedScore * 0.2), 0, 1);
  }

  private averageJoint(
    frames: PoseFrame[],
    hand: PunchHand,
    joint: "shoulder" | "elbow" | "wrist",
  ): SmoothedJoint {
    let sumX = 0;
    let sumY = 0;
    let sumZ = 0;
    let count = 0;

    for (const frame of frames) {
      const point = this.selectJoint(frame, hand, joint);
      sumX += point.x;
      sumY += point.y;
      sumZ += point.z;
      count += 1;
    }

    if (count === 0) {
      return { x: 0, y: 0, z: 0 };
    }

    return {
      x: sumX / count,
      y: sumY / count,
      z: sumZ / count,
    };
  }

  private selectJoint(frame: PoseFrame, hand: PunchHand, joint: "shoulder" | "elbow" | "wrist") {
    if (hand === "left") {
      if (joint === "shoulder") {
        return frame.keypoints.leftShoulder;
      }

      if (joint === "elbow") {
        return frame.keypoints.leftElbow;
      }

      return frame.keypoints.leftWrist;
    }

    if (joint === "shoulder") {
      return frame.keypoints.rightShoulder;
    }

    if (joint === "elbow") {
      return frame.keypoints.rightElbow;
    }

    return frame.keypoints.rightWrist;
  }

  private computeAverageShoulderWidth(frames: PoseFrame[]): number {
    if (frames.length === 0) {
      return this.config.minimumShoulderWidth;
    }

    let total = 0;

    for (const frame of frames) {
      total += this.computeShoulderWidth(frame);
    }

    return Math.max(total / frames.length, this.config.minimumShoulderWidth);
  }

  private computeShoulderWidth(frame: PoseFrame): number {
    return Math.max(Math2D.distance(frame.keypoints.leftShoulder, frame.keypoints.rightShoulder), this.config.minimumShoulderWidth);
  }

  private computeShoulderSpan(frame: PoseFrame): number {
    return frame.keypoints.rightShoulder.x - frame.keypoints.leftShoulder.x;
  }

  private selectActivePunch(): ActivePunch | null {
    const activeState = [this.leftState, this.rightState].find((state) => state.state !== "IDLE");

    if (activeState === undefined) {
      return null;
    }

    return {
      hand: activeState.hand,
      type: activeState.lastType,
      state: activeState.state,
      direction: activeState.direction,
      confidence: this.computeConfidence(1, activeState.extension, Math.hypot(activeState.frame.velocity.x, activeState.frame.velocity.y)),
      extension: activeState.extension,
    };
  }
}

import type { NormalizedLandmark } from "@mediapipe/tasks-vision";

export interface Point2D {
  x: number;
  y: number;
}

export interface Vector2D {
  x: number;
  y: number;
}

export interface LandmarkPoint extends Point2D {
  z: number;
  visibility: number;
}

export interface PoseKeypoints {
  leftShoulder: LandmarkPoint;
  rightShoulder: LandmarkPoint;
  leftElbow: LandmarkPoint;
  rightElbow: LandmarkPoint;
  leftWrist: LandmarkPoint;
  rightWrist: LandmarkPoint;
}

export interface PoseFrame {
  timestampMs: number;
  confidence: number;
  rawLandmarks: readonly NormalizedLandmark[];
  keypoints: PoseKeypoints;
  fists: {
    left: boolean;
    right: boolean;
  };
}

export type PunchHand = "left" | "right";
export type PunchType = "punch";
export type PunchState = "IDLE" | "START" | "EXTENDING" | "FULL_EXTENSION" | "RETRACTING";
export type MovementDirection = "LEFT" | "RIGHT" | "STILL";

export interface WristSample extends Point2D {
  timestampMs: number;
}

export interface PoseDebugState {
  leftVelocity: Vector2D;
  rightVelocity: Vector2D;
  leftTrail: readonly WristSample[];
  rightTrail: readonly WristSample[];
  shoulderRotationDelta: number;
  leftElbowAngle: number;
  rightElbowAngle: number;
  leftDistanceFromShoulder: number;
  rightDistanceFromShoulder: number;
  leftDirection: MovementDirection;
  rightDirection: MovementDirection;
}

export interface ActivePunch {
  hand: PunchHand;
  type: PunchType;
  state: PunchState;
  direction: MovementDirection;
  confidence: number;
  extension: number;
}

export interface PunchEvent {
  hand: PunchHand;
  type: PunchType;
  timestampMs: number;
  confidence: number;
}

export interface PunchTrackerFrameResult {
  count: number;
  activePunch: ActivePunch | null;
  lastPunch: PunchEvent | null;
  debug: PoseDebugState;
}

export interface PoseRenderFrame {
  pose: PoseFrame | null;
  tracker: PunchTrackerFrameResult;
  fps: number;
}

export interface CameraStatus {
  ready: boolean;
  error: string | null;
  stream: MediaStream | null;
}

export interface PoseRuntimeStatus {
  ready: boolean;
  error: string | null;
}

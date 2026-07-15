import type { MutableRefObject } from "react";
import {
  FilesetResolver,
  PoseLandmarker,
  type NormalizedLandmark,
  type PoseLandmarkerResult,
} from "@mediapipe/tasks-vision";
import { useEffect, useRef, useState } from "react";
import { PunchTracker } from "../PunchTracker";
import type {
  LandmarkPoint,
  PoseFrame,
  PoseKeypoints,
  PoseRenderFrame,
  PoseRuntimeStatus,
} from "../types";

const LEFT_SHOULDER_INDEX = 11;
const RIGHT_SHOULDER_INDEX = 12;
const LEFT_ELBOW_INDEX = 13;
const RIGHT_ELBOW_INDEX = 14;
const LEFT_WRIST_INDEX = 15;
const RIGHT_WRIST_INDEX = 16;
const TRACKING_CONFIDENCE_GATE = 0.65;

function createEmptyLandmark(): LandmarkPoint {
  return { x: 0, y: 0, z: 0, visibility: 0 };
}

function createEmptyPoseKeypoints(): PoseKeypoints {
  return {
    leftShoulder: createEmptyLandmark(),
    rightShoulder: createEmptyLandmark(),
    leftElbow: createEmptyLandmark(),
    rightElbow: createEmptyLandmark(),
    leftWrist: createEmptyLandmark(),
    rightWrist: createEmptyLandmark(),
  };
}

interface PoseHookValue {
  frame: PoseRenderFrame;
  status: PoseRuntimeStatus;
}

export function usePose(videoElement: HTMLVideoElement | null, cameraReady: boolean): PoseHookValue {
  const trackerRef = useRef<PunchTracker>(new PunchTracker());
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const animationFrameIdRef = useRef<number | null>(null);
  const frameCounterRef = useRef(0);
  const lastFpsSampleTimeRef = useRef(0);
  const currentFpsRef = useRef(0);

  const [status, setStatus] = useState<PoseRuntimeStatus>({ ready: false, error: null });
  const [frame, setFrame] = useState<PoseRenderFrame>({
    pose: null,
    tracker: {
      count: 0,
      activePunch: null,
      lastPunch: null,
      debug: {
        leftVelocity: { x: 0, y: 0 },
        rightVelocity: { x: 0, y: 0 },
        leftTrail: [],
        rightTrail: [],
        shoulderRotationDelta: 0,
        leftElbowAngle: 0,
        rightElbowAngle: 0,
        leftDistanceFromShoulder: 0,
        rightDistanceFromShoulder: 0,
        leftDirection: "STILL",
        rightDirection: "STILL",
      },
    },
    fps: 0,
  });

  useEffect(() => {
    let cancelled = false;

    const initialize = async (): Promise<void> => {
      if (!cameraReady) {
        return;
      }

      try {
        const vision = await FilesetResolver.forVisionTasks("/mediapipe");
        const landmarker = await createPoseLandmarker(vision);

        if (cancelled) {
          landmarker.close();
          return;
        }

        landmarkerRef.current = landmarker;
        setStatus({ ready: true, error: null });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to initialize pose landmarker.";
        setStatus({ ready: false, error: message });
      }
    };

    void initialize();

    return () => {
      cancelled = true;

      if (animationFrameIdRef.current !== null) {
        cancelAnimationFrame(animationFrameIdRef.current);
      }

      if (landmarkerRef.current !== null) {
        landmarkerRef.current.close();
        landmarkerRef.current = null;
      }
    };
  }, [cameraReady]);

  useEffect(() => {
    if (!cameraReady || !status.ready || videoElement === null) {
      return undefined;
    }

    const detect = (): void => {
      const landmarker = landmarkerRef.current;

      if (landmarker === null || videoElement.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
        animationFrameIdRef.current = requestAnimationFrame(detect);
        return;
      }

      const timestampMs = performance.now();
      const result = landmarker.detectForVideo(videoElement, timestampMs);
      const pose = createPoseFrame(result, timestampMs);

      if (pose !== null) {
        const tracker =
          pose.confidence >= TRACKING_CONFIDENCE_GATE
            ? trackerRef.current.update(pose)
            : trackerRef.current.hold();

        updateFps(timestampMs, frameCounterRef, lastFpsSampleTimeRef, currentFpsRef);

        setFrame({
          pose,
          tracker,
          fps: currentFpsRef.current,
        });
      }

      animationFrameIdRef.current = requestAnimationFrame(detect);
    };

    animationFrameIdRef.current = requestAnimationFrame(detect);

    return () => {
      if (animationFrameIdRef.current !== null) {
        cancelAnimationFrame(animationFrameIdRef.current);
        animationFrameIdRef.current = null;
      }
    };
  }, [cameraReady, status.ready, videoElement]);

  return { frame, status };
}

function updateFps(
  timestampMs: number,
  frameCounterRef: MutableRefObject<number>,
  lastFpsSampleTimeRef: MutableRefObject<number>,
  currentFpsRef: MutableRefObject<number>,
): void {
  frameCounterRef.current += 1;

  if (lastFpsSampleTimeRef.current === 0) {
    lastFpsSampleTimeRef.current = timestampMs;
    return;
  }

  const elapsedMs = timestampMs - lastFpsSampleTimeRef.current;

  if (elapsedMs >= 250) {
    currentFpsRef.current = (frameCounterRef.current * 1000) / elapsedMs;
    frameCounterRef.current = 0;
    lastFpsSampleTimeRef.current = timestampMs;
  }
}

function createPoseFrame(
  result: PoseLandmarkerResult,
  timestampMs: number,
): PoseFrame | null {
  const landmarks = result.landmarks[0];

  if (landmarks === undefined) {
    return null;
  }

  const keypoints = createEmptyPoseKeypoints();
  assignLandmark(keypoints.leftShoulder, landmarks[LEFT_SHOULDER_INDEX]);
  assignLandmark(keypoints.rightShoulder, landmarks[RIGHT_SHOULDER_INDEX]);
  assignLandmark(keypoints.leftElbow, landmarks[LEFT_ELBOW_INDEX]);
  assignLandmark(keypoints.rightElbow, landmarks[RIGHT_ELBOW_INDEX]);
  assignLandmark(keypoints.leftWrist, landmarks[LEFT_WRIST_INDEX]);
  assignLandmark(keypoints.rightWrist, landmarks[RIGHT_WRIST_INDEX]);

  const confidence = Math.min(
    keypoints.leftShoulder.visibility,
    keypoints.rightShoulder.visibility,
    keypoints.leftElbow.visibility,
    keypoints.rightElbow.visibility,
    keypoints.leftWrist.visibility,
    keypoints.rightWrist.visibility,
  );

  return {
    timestampMs,
    confidence,
    rawLandmarks: landmarks,
    keypoints,
  };
}

function assignLandmark(target: LandmarkPoint, source: NormalizedLandmark | undefined): void {
  if (source === undefined) {
    target.x = 0;
    target.y = 0;
    target.z = 0;
    target.visibility = 0;
    return;
  }

  target.x = source.x;
  target.y = source.y;
  target.z = source.z;
  target.visibility = source.visibility;
}

async function createPoseLandmarker(vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>): Promise<PoseLandmarker> {
  try {
    return await PoseLandmarker.createFromOptions(vision, createLandmarkerOptions("GPU"));
  } catch {
    return PoseLandmarker.createFromOptions(vision, createLandmarkerOptions("CPU"));
  }
}

function createLandmarkerOptions(delegate: "CPU" | "GPU") {
  return {
    baseOptions: {
      modelAssetPath: "/models/pose_landmarker_lite.task",
      delegate,
    },
    runningMode: "VIDEO" as const,
    numPoses: 1,
    minPoseDetectionConfidence: 0.55,
    minPosePresenceConfidence: 0.55,
    minTrackingConfidence: 0.55,
    outputSegmentationMasks: false,
  };
}

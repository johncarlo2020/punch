import { useEffect, useRef } from "react";
import { PoseLandmarker } from "@mediapipe/tasks-vision";
import type { PoseRenderFrame, WristSample } from "../types";

interface PoseCanvasProps {
  frame: PoseRenderFrame;
  videoElement: HTMLVideoElement | null;
}

export function PoseCanvas({ frame, videoElement }: PoseCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;

    if (canvas === null || videoElement === null) {
      return;
    }

    const context = canvas.getContext("2d");

    if (context === null) {
      return;
    }

    const width = videoElement.videoWidth;
    const height = videoElement.videoHeight;

    if (width === 0 || height === 0) {
      return;
    }

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    context.clearRect(0, 0, width, height);

    if (frame.pose === null) {
      return;
    }

    drawSkeleton(context, frame.pose.rawLandmarks, width, height);
    drawTrail(context, frame.tracker.debug.leftTrail, width, height, "#66f2ff");
    drawTrail(context, frame.tracker.debug.rightTrail, width, height, "#ff8a5b");
    drawHandCircle(
      context,
      frame.pose.keypoints.leftWrist,
      width,
      height,
      frame.tracker.activePunch?.hand === "left" ? "#ffffff" : "#66f2ff",
    );
    drawHandCircle(
      context,
      frame.pose.keypoints.rightWrist,
      width,
      height,
      frame.tracker.activePunch?.hand === "right" ? "#ffffff" : "#ff8a5b",
    );
    drawVelocity(context, frame.pose.keypoints.leftWrist, frame.tracker.debug.leftVelocity, width, height, "#66f2ff");
    drawVelocity(context, frame.pose.keypoints.rightWrist, frame.tracker.debug.rightVelocity, width, height, "#ff8a5b");
    drawDirection(context, frame, width);
  }, [frame, videoElement]);

  return <canvas ref={canvasRef} className="pose-canvas" />;
}

function drawSkeleton(
  context: CanvasRenderingContext2D,
  landmarks: readonly { x: number; y: number; visibility: number }[],
  width: number,
  height: number,
): void {
  context.save();
  context.strokeStyle = "rgba(255,255,255,0.78)";
  context.lineWidth = 3;

  for (const connection of PoseLandmarker.POSE_CONNECTIONS) {
    const start = landmarks[connection.start];
    const end = landmarks[connection.end];

    if (start === undefined || end === undefined || start.visibility < 0.35 || end.visibility < 0.35) {
      continue;
    }

    context.beginPath();
    context.moveTo((1 - start.x) * width, start.y * height);
    context.lineTo((1 - end.x) * width, end.y * height);
    context.stroke();
  }

  context.restore();
}

function drawTrail(
  context: CanvasRenderingContext2D,
  trail: readonly WristSample[],
  width: number,
  height: number,
  color: string,
): void {
  if (trail.length < 2) {
    return;
  }

  context.save();
  context.strokeStyle = color;
  context.lineWidth = 4;
  context.beginPath();

  for (let index = 0; index < trail.length; index += 1) {
    const sample = trail[index];
    const x = (1 - sample.x) * width;
    const y = sample.y * height;

    if (index === 0) {
      context.moveTo(x, y);
    } else {
      context.lineTo(x, y);
    }
  }

  context.stroke();
  context.restore();
}

function drawVelocity(
  context: CanvasRenderingContext2D,
  origin: { x: number; y: number },
  velocity: { x: number; y: number },
  width: number,
  height: number,
  color: string,
): void {
  const startX = (1 - origin.x) * width;
  const startY = origin.y * height;
  const scale = width * 12;
  const endX = startX - (velocity.x * scale);
  const endY = startY + (velocity.y * scale);

  context.save();
  context.strokeStyle = color;
  context.fillStyle = color;
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(startX, startY);
  context.lineTo(endX, endY);
  context.stroke();
  context.beginPath();
  context.arc(startX, startY, 5, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawDirection(context: CanvasRenderingContext2D, frame: PoseRenderFrame, width: number): void {
  const activePunch = frame.tracker.activePunch;

  if (activePunch === null) {
    return;
  }

  const directionLabel = `${activePunch.type.toUpperCase()} ${activePunch.direction}`;

  context.save();
  context.fillStyle = "rgba(10, 15, 25, 0.68)";
  context.fillRect(24, 24, 240, 68);
  context.fillStyle = "#f7fbff";
  context.font = "700 24px 'Segoe UI'";
  context.fillText(directionLabel, 40, 68);

  context.strokeStyle = "#ffd166";
  context.lineWidth = 5;
  context.beginPath();
  context.moveTo(width - 180, 64);
  context.lineTo(width - 72, 64);
  context.lineTo(width - 104, 40);
  context.moveTo(width - 72, 64);
  context.lineTo(width - 104, 88);
  context.stroke();
  context.restore();
}

function drawHandCircle(
  context: CanvasRenderingContext2D,
  wrist: { x: number; y: number; visibility: number },
  width: number,
  height: number,
  color: string,
): void {
  if (wrist.visibility < 0.25) {
    return;
  }

  const x = (1 - wrist.x) * width;
  const y = wrist.y * height;
  const radius = Math.max(24, Math.min(width, height) * 0.055);

  context.save();
  context.globalAlpha = 0.28;
  context.fillStyle = color;
  context.strokeStyle = color;
  context.lineWidth = 3;
  context.beginPath();
  context.arc(x, y, radius, 0, Math.PI * 2);
  context.fill();
  context.globalAlpha = 0.8;
  context.stroke();
  context.restore();
}

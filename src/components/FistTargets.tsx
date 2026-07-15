import type { PoseFrame, PunchHand } from "../types";

interface FistTargetsProps {
  pose: PoseFrame | null;
}

export function FistTargets({ pose }: FistTargetsProps) {
  if (pose === null) {
    return null;
  }

  return (
    <>
      <FistCircle pose={pose} hand="left" />
      <FistCircle pose={pose} hand="right" />
    </>
  );
}

function FistCircle({ pose, hand }: { pose: PoseFrame; hand: PunchHand }) {
  const wrist = hand === "left" ? pose.keypoints.leftWrist : pose.keypoints.rightWrist;
  const shoulder = hand === "left" ? pose.keypoints.leftShoulder : pose.keypoints.rightShoulder;
  const color = hand === "left" ? "#66f2ff" : "#ff8a5b";
  const forwardDepth = shoulder.z - wrist.z;
  const depthScale = Math.max(0.85, Math.min(1.8, 1 + forwardDepth * 2.4));

  if (wrist.visibility < 0.25) {
    return null;
  }

  return (
    <div
      className="fist-target"
      style={{
        left: `${(1 - wrist.x) * 100}%`,
        top: `${wrist.y * 100}%`,
        borderColor: color,
        color,
        backgroundColor: pose.fists[hand] ? `${color}38` : "transparent",
        transform: `translate(-50%, -50%) scale(${depthScale})`,
      }}
      aria-hidden="true"
    />
  );
}

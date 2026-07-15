import type { PunchHand, PunchType } from "./types";

export interface PunchClassificationInput {
  hand: PunchHand;
  horizontalVelocity: number;
  depthVelocity: number;
  shoulderRotationDelta: number;
  elbowAngle: number;
}

export class PunchClassifier {
  private readonly hookHorizontalThreshold = 0.04;

  private readonly hookVerticalLimit = 0.045;

  private readonly crossShoulderRotationThreshold = 0.02;

  // Hooks are mostly lateral arcs, while crosses rotate the shoulders more than jabs.
  public classify(input: PunchClassificationInput): PunchType {
    const horizontalSpeed = Math.abs(input.horizontalVelocity);
    const depthSpeed = Math.abs(input.depthVelocity);

    if (horizontalSpeed >= this.hookHorizontalThreshold && depthSpeed <= this.hookVerticalLimit && input.elbowAngle < 155) {
      return input.hand === "left" ? "left_hook" : "right_hook";
    }

    if (Math.abs(input.shoulderRotationDelta) >= this.crossShoulderRotationThreshold) {
      return "cross";
    }

    return "jab";
  }
}

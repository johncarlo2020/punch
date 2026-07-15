import type { Point2D, Vector2D } from "../types";
import { Math2D } from "./math";

export class AngleMath {
  private static readonly vectorA: Vector2D = { x: 0, y: 0 };

  private static readonly vectorB: Vector2D = { x: 0, y: 0 };

  // Elbow extension is a robust cue for punches because the joint opens during the strike.
  public static angleAtJoint(start: Point2D, joint: Point2D, end: Point2D): number {
    Math2D.subtract(start, joint, AngleMath.vectorA);
    Math2D.subtract(end, joint, AngleMath.vectorB);

    const magnitudeProduct = Math2D.magnitude(AngleMath.vectorA) * Math2D.magnitude(AngleMath.vectorB);

    if (magnitudeProduct <= Number.EPSILON) {
      return 0;
    }

    const cosine = Math2D.clamp(Math2D.dot(AngleMath.vectorA, AngleMath.vectorB) / magnitudeProduct, -1, 1);
    return (Math.acos(cosine) * 180) / Math.PI;
  }
}
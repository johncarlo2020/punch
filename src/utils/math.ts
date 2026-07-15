import type { Point2D, Vector2D } from "../types";

export class Math2D {
  public static clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max);
  }

  public static distance(a: Point2D, b: Point2D): number {
    return Math.hypot(b.x - a.x, b.y - a.y);
  }

  public static subtract(a: Point2D, b: Point2D, target: Vector2D): Vector2D {
    target.x = a.x - b.x;
    target.y = a.y - b.y;
    return target;
  }

  public static magnitude(vector: Vector2D): number {
    return Math.hypot(vector.x, vector.y);
  }

  public static dot(a: Vector2D, b: Vector2D): number {
    return a.x * b.x + a.y * b.y;
  }
}
import type { Vector2D, WristSample } from "./types";
import { MovingAverageSmoother, type SmoothingPoint } from "./utils/smoothing";

export interface VelocityFrame {
  point: WristSample;
  velocity: Vector2D;
}

export class VelocityFilter {
  private readonly smoother: MovingAverageSmoother;

  private readonly currentPoint: SmoothingPoint = { x: 0, y: 0, timestampMs: 0 };

  private readonly previousPoint: SmoothingPoint = { x: 0, y: 0, timestampMs: 0 };

  private initialized = false;

  public constructor(historySize: number) {
    this.smoother = new MovingAverageSmoother(historySize);
  }

  // Velocity is computed from consecutive smoothed points to avoid counting sub-pixel jitter as a strike.
  public update(x: number, y: number, timestampMs: number, target: VelocityFrame): VelocityFrame {
    this.smoother.add(x, y, timestampMs, this.currentPoint);

    if (!this.initialized) {
      this.previousPoint.x = this.currentPoint.x;
      this.previousPoint.y = this.currentPoint.y;
      this.previousPoint.timestampMs = this.currentPoint.timestampMs;
      this.initialized = true;
    }

    const deltaTimeMs = Math.max(this.currentPoint.timestampMs - this.previousPoint.timestampMs, 1);
    target.point.x = this.currentPoint.x;
    target.point.y = this.currentPoint.y;
    target.point.timestampMs = this.currentPoint.timestampMs;
    target.velocity.x = (this.currentPoint.x - this.previousPoint.x) / deltaTimeMs;
    target.velocity.y = (this.currentPoint.y - this.previousPoint.y) / deltaTimeMs;

    this.previousPoint.x = this.currentPoint.x;
    this.previousPoint.y = this.currentPoint.y;
    this.previousPoint.timestampMs = this.currentPoint.timestampMs;

    return target;
  }

  public fillTrail(target: WristSample[]): void {
    this.smoother.fillTrail(target);
  }
}
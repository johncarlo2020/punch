export interface SmoothingPoint {
  x: number;
  y: number;
  timestampMs: number;
}

export class MovingAverageSmoother {
  private readonly capacity: number;

  private readonly xs: Float32Array;

  private readonly ys: Float32Array;

  private readonly timestamps: Float64Array;

  private count = 0;

  private cursor = 0;

  public constructor(capacity: number) {
    this.capacity = capacity;
    this.xs = new Float32Array(capacity);
    this.ys = new Float32Array(capacity);
    this.timestamps = new Float64Array(capacity);
  }

  // A moving average suppresses wrist jitter so velocity reflects intent, not detector noise.
  public add(x: number, y: number, timestampMs: number, target: SmoothingPoint): SmoothingPoint {
    this.xs[this.cursor] = x;
    this.ys[this.cursor] = y;
    this.timestamps[this.cursor] = timestampMs;

    this.cursor = (this.cursor + 1) % this.capacity;
    this.count = Math.min(this.count + 1, this.capacity);

    let sumX = 0;
    let sumY = 0;

    for (let index = 0; index < this.count; index += 1) {
      sumX += this.xs[index];
      sumY += this.ys[index];
    }

    target.x = sumX / this.count;
    target.y = sumY / this.count;
    target.timestampMs = timestampMs;
    return target;
  }

  public fillTrail(target: SmoothingPoint[]): void {
    target.length = this.count;
    const start = this.count === this.capacity ? this.cursor : 0;

    for (let index = 0; index < this.count; index += 1) {
      const sourceIndex = (start + index) % this.capacity;
      const existing = target[index];

      if (existing !== undefined) {
        existing.x = this.xs[sourceIndex];
        existing.y = this.ys[sourceIndex];
        existing.timestampMs = this.timestamps[sourceIndex];
      } else {
        target[index] = {
          x: this.xs[sourceIndex],
          y: this.ys[sourceIndex],
          timestampMs: this.timestamps[sourceIndex],
        };
      }
    }
  }
}
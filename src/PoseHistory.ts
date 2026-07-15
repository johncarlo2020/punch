import type { PoseFrame } from "./types";

export class PoseHistory {
  private readonly frames: Array<PoseFrame | null>;

  private cursor = 0;

  private count = 0;

  public constructor(capacity: number) {
    this.frames = new Array<PoseFrame | null>(capacity).fill(null);
  }

  public push(frame: PoseFrame): void {
    this.frames[this.cursor] = frame;
    this.cursor = (this.cursor + 1) % this.frames.length;
    this.count = Math.min(this.count + 1, this.frames.length);
  }

  public latest(): PoseFrame | null {
    if (this.count === 0) {
      return null;
    }

    const index = (this.cursor - 1 + this.frames.length) % this.frames.length;
    return this.frames[index];
  }

  public recent(limit = this.count): PoseFrame[] {
    if (this.count === 0 || limit <= 0) {
      return [];
    }

    const length = Math.min(limit, this.count);
    const frames = new Array<PoseFrame>(length);

    for (let index = 0; index < length; index += 1) {
      const sourceIndex = (this.cursor - length + index + this.frames.length) % this.frames.length;
      const frame = this.frames[sourceIndex];

      if (frame !== null) {
        frames[index] = frame;
      }
    }

    return frames.filter((frame): frame is PoseFrame => frame !== undefined);
  }
}

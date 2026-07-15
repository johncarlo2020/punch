import { forwardRef } from "react";

interface CameraProps {
  mirrored?: boolean;
}

export const Camera = forwardRef<HTMLVideoElement, CameraProps>(function Camera(
  { mirrored = true },
  ref,
) {
  return (
    <video
      ref={ref}
      className="camera-feed"
      style={{ transform: mirrored ? "scaleX(-1)" : "none" }}
    />
  );
});
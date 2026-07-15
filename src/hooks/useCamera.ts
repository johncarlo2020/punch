import { useEffect, useState } from "react";
import type { CameraStatus } from "../types";

export function useCamera(videoElement: HTMLVideoElement | null): CameraStatus {
  const [status, setStatus] = useState<CameraStatus>({
    ready: false,
    error: null,
    stream: null,
  });

  useEffect(() => {
    if (videoElement === null) {
      return undefined;
    }

    let cancelled = false;
    let activeStream: MediaStream | null = null;

    const initialize = async (): Promise<void> => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: "user",
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 60, max: 60 },
          },
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        activeStream = stream;
        videoElement.srcObject = stream;
        videoElement.playsInline = true;
        videoElement.muted = true;
        await videoElement.play();

        if (!cancelled) {
          setStatus({ ready: true, error: null, stream });
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to access webcam.";

        if (!cancelled) {
          setStatus({ ready: false, error: message, stream: null });
        }
      }
    };

    void initialize();

    return () => {
      cancelled = true;

      if (activeStream !== null) {
        activeStream.getTracks().forEach((track) => track.stop());
      }

      if (videoElement.srcObject instanceof MediaStream) {
        videoElement.srcObject = null;
      }
    };
  }, [videoElement]);

  return status;
}
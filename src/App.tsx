import { useCallback, useState } from "react";
import { Camera } from "./components/Camera";
import { PoseCanvas } from "./components/PoseCanvas";
import { useCamera } from "./hooks/useCamera";
import { usePose } from "./hooks/usePose";
import "./App.css";

function App() {
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null);
  const handleVideoRef = useCallback((element: HTMLVideoElement | null): void => {
    setVideoElement(element);
  }, []);
  const camera = useCamera(videoElement);
  const pose = usePose(videoElement, camera.ready);

  const activePunch = pose.frame.tracker.activePunch;
  const lastPunch = pose.frame.tracker.lastPunch;
  const statusMessage = camera.error ?? pose.status.error ?? (pose.status.ready ? "Tracking live" : "Initializing pose runtime");

  return (
    <main className="app-shell">
      <section className="hero-panel">
        <div className="hero-copy">
          <p className="eyebrow">Tauri 2 Offline Vision</p>
          <h1>Punch Tracker</h1>
          <p className="summary">
            Local webcam pose estimation with MediaPipe Tasks Vision, wrist smoothing, velocity-based punch
            detection, and live classification for jab, cross, and hooks.
          </p>
        </div>

        <div className="stats-grid">
          <article className="stat-card accent-cyan">
            <span className="stat-label">FPS</span>
            <strong className="stat-value">{pose.frame.fps.toFixed(1)}</strong>
          </article>
          <article className="stat-card accent-orange">
            <span className="stat-label">Punch Count</span>
            <strong className="stat-value">{pose.frame.tracker.count}</strong>
          </article>
          <article className="stat-card accent-gold">
            <span className="stat-label">Confidence</span>
            <strong className="stat-value">
              {activePunch !== null ? `${(activePunch.confidence * 100).toFixed(0)}%` : "0%"}
            </strong>
          </article>
        </div>
      </section>

      <section className="workspace-panel">
        <div className="viewport-frame">
          <Camera ref={handleVideoRef} />
          <PoseCanvas frame={pose.frame} videoElement={videoElement} />
          <div className="hud-chip hud-top-left">{statusMessage}</div>
          <div className="hud-chip hud-top-right">
            {activePunch !== null ? `${activePunch.type} • ${activePunch.state}` : "IDLE"}
          </div>
        </div>

        <aside className="debug-panel">
          <div className="debug-group">
            <h2>Detection</h2>
            <p>Camera: {camera.ready ? "ready" : "waiting"}</p>
            <p>Pose: {pose.status.ready ? "ready" : "loading"}</p>
            <p>Last punch: {lastPunch !== null ? `${lastPunch.type} (${lastPunch.hand})` : "none"}</p>
          </div>

          <div className="debug-group">
            <h2>Left Arm</h2>
            <p>Velocity X: {pose.frame.tracker.debug.leftVelocity.x.toFixed(4)}</p>
            <p>Elbow angle: {pose.frame.tracker.debug.leftElbowAngle.toFixed(1)}°</p>
            <p>Direction: {pose.frame.tracker.debug.leftDirection}</p>
          </div>

          <div className="debug-group">
            <h2>Right Arm</h2>
            <p>Velocity X: {pose.frame.tracker.debug.rightVelocity.x.toFixed(4)}</p>
            <p>Elbow angle: {pose.frame.tracker.debug.rightElbowAngle.toFixed(1)}°</p>
            <p>Direction: {pose.frame.tracker.debug.rightDirection}</p>
          </div>

          <div className="debug-group">
            <h2>Rotation</h2>
            <p>Shoulder delta: {pose.frame.tracker.debug.shoulderRotationDelta.toFixed(4)}</p>
            <p>Movement target: left to right</p>
            <p>Smoothing: moving average of 5 wrist samples</p>
          </div>
        </aside>
      </section>
    </main>
  );
}

export default App;

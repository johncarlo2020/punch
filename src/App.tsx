import { useCallback, useState } from "react";
import { Camera } from "./components/Camera";
import { PunchTarget } from "./components/PunchTarget";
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
  const [targetPunchCount, setTargetPunchCount] = useState(0);
  const [bagDepth, setBagDepth] = useState(-2.8);
  const [punchMultiplier, setPunchMultiplier] = useState(4);

  const handlePunch = useCallback(() => {
    setTargetPunchCount((count) => count + 1);
  }, []);

  return (
    <main className="camera-screen">
      <Camera ref={handleVideoRef} />
      <PunchTarget pose={pose.frame.pose} onPunch={handlePunch} bagDepth={bagDepth} punchMultiplier={punchMultiplier} />
      <div className="punch-counter" aria-label="Punch count">
        {targetPunchCount}
      </div>
      <div style={{
        position: "absolute", bottom: 16, left: "50%", transform: "translateX(-50%)",
        background: "rgba(0,0,0,0.65)", borderRadius: 12, padding: "12px 20px",
        display: "flex", flexDirection: "column", gap: 10, zIndex: 10,
        color: "#fff", fontSize: 13, backdropFilter: "blur(6px)", minWidth: 260,
      }}>
        <label style={{ display: "flex", justifyContent: "space-between" }}>
          <span>Bag depth (Z): <b>{bagDepth.toFixed(1)}</b></span>
          <input type="range" min={-6} max={-0.5} step={0.1}
            value={bagDepth}
            onChange={(e) => setBagDepth(Number(e.target.value))}
            style={{ width: 140 }}
          />
        </label>
        <label style={{ display: "flex", justifyContent: "space-between" }}>
          <span>Punch reach: <b>{punchMultiplier.toFixed(0)}</b></span>
          <input type="range" min={2} max={30} step={1}
            value={punchMultiplier}
            onChange={(e) => setPunchMultiplier(Number(e.target.value))}
            style={{ width: 140 }}
          />
        </label>
      </div>
    </main>
  );
}

export default App;


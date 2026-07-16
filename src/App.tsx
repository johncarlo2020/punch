import { useCallback, useEffect, useRef, useState } from "react";
import { Camera } from "./components/Camera";
import { PunchTarget, type PunchHitEvent } from "./components/PunchTarget";
import { useCamera } from "./hooks/useCamera";
import { usePose } from "./hooks/usePose";
import "./App.css";
import landingPageAsset from "./assets/001_Landing Page.webp";
import startButtonAsset from "./assets/001_Start Button.webp";
import instructionPageAsset from "./assets/002_Instruction Page.webp";
import instructionBannerAsset from "./assets/002_Instruction.webp";
import readyButtonAsset from "./assets/002_Ready To Fight Button.webp";
import countdownPageAsset from "./assets/003_Countdown Page.webp";
import fightAsset from "./assets/003_Fight.webp";
import gameplayBgAsset from "./assets/004_Game Play Page.webp";
import powAsset from "./assets/004_Pow.webp";
import scorePanelAsset from "./assets/004_Score.webp";
import timePanelAsset from "./assets/004_Time.webp";
import scoringPageAsset from "./assets/005_Scoring Page.webp";
import playAgainButtonAsset from "./assets/005_Play Again Button.webp";
import countdownAudioAsset from "./assets/audio/1,2,3 GO.mp3.mpeg?url";
import bgmAudioAsset from "./assets/audio/BGM.mp3.mpeg?url";
import buttonAndPunchAudioAsset from "./assets/audio/Button & Punch.mp3.mpeg?url";
import congratulationsAudioAsset from "./assets/audio/Congratulations.mp3.mpeg?url";

type ScreenState = "landing" | "instructions" | "countdown" | "fight" | "live" | "scoring";

interface HitEffect {
  id: number;
  x: number;
  y: number;
  points: number;
}

function App() {
  const [videoElement, setVideoElement] = useState<HTMLVideoElement | null>(null);
  const handleVideoRef = useCallback((element: HTMLVideoElement | null): void => {
    setVideoElement(element);
  }, []);
  const [screen, setScreen] = useState<ScreenState>("landing");
  const [countdownValue, setCountdownValue] = useState(3);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const camera = useCamera(videoElement);
  const pose = usePose(videoElement, screen === "live" && camera.ready);
  const [score, setScore] = useState(0);
  const [finalScore, setFinalScore] = useState(0);
  const [timerDuration, setTimerDuration] = useState(30);
  const [scorePerPunch, setScorePerPunch] = useState(10);
  const [defaultDepth, setDefaultDepth] = useState(-2.8);
  const [defaultPunchDistance, setDefaultPunchDistance] = useState(4);
  const [roundTime, setRoundTime] = useState(timerDuration);
  const [effects, setEffects] = useState<HitEffect[]>([]);
  const [bagDepth, setBagDepth] = useState(defaultDepth);
  const [punchMultiplier, setPunchMultiplier] = useState(defaultPunchDistance);
  const bgmAudioRef = useRef<HTMLAudioElement | null>(null);
  const buttonAndPunchAudioRef = useRef<HTMLAudioElement | null>(null);
  const countdownAudioRef = useRef<HTMLAudioElement | null>(null);
  const congratulationsAudioRef = useRef<HTMLAudioElement | null>(null);
  const previousScreenRef = useRef<ScreenState>("landing");

  useEffect(() => {
    const bgm = new Audio(bgmAudioAsset);
    bgm.loop = true;
    bgm.preload = "auto";
    bgm.volume = 0.45;

    const buttonAndPunch = new Audio(buttonAndPunchAudioAsset);
    buttonAndPunch.preload = "auto";
    buttonAndPunch.volume = 0.8;

    const countdown = new Audio(countdownAudioAsset);
    countdown.preload = "auto";
    countdown.volume = 0.95;

    const congratulations = new Audio(congratulationsAudioAsset);
    congratulations.preload = "auto";
    congratulations.volume = 0.95;

    bgmAudioRef.current = bgm;
    buttonAndPunchAudioRef.current = buttonAndPunch;
    countdownAudioRef.current = countdown;
    congratulationsAudioRef.current = congratulations;

    return () => {
      for (const audio of [bgm, buttonAndPunch, countdown, congratulations]) {
        audio.pause();
        audio.currentTime = 0;
      }
      bgmAudioRef.current = null;
      buttonAndPunchAudioRef.current = null;
      countdownAudioRef.current = null;
      congratulationsAudioRef.current = null;
    };
  }, []);

  const playAudio = useCallback((audio: HTMLAudioElement | null, restart: boolean): void => {
    if (audio === null) {
      return;
    }

    if (restart) {
      audio.currentTime = 0;
    }

    void audio.play().catch(() => {
      // Ignore blocked autoplay errors until the user interacts.
    });
  }, []);

  useEffect(() => {
    playAudio(bgmAudioRef.current, false);
  }, [playAudio, screen]);

  useEffect(() => {
    const previousScreen = previousScreenRef.current;

    if (screen !== previousScreen) {
      if (screen === "countdown") {
        playAudio(countdownAudioRef.current, true);
      }

      if (screen === "scoring") {
        playAudio(congratulationsAudioRef.current, true);
      }
    }

    previousScreenRef.current = screen;
  }, [playAudio, screen]);

  useEffect(() => {
    const handleKeydown = (event: KeyboardEvent): void => {
      if (event.key !== "F11") {
        return;
      }

      event.preventDefault();

      if (document.fullscreenElement === null) {
        void document.documentElement.requestFullscreen().catch(() => {
          // Ignore fullscreen errors for unsupported environments.
        });
        return;
      }

      void document.exitFullscreen().catch(() => {
        // Ignore fullscreen errors for unsupported environments.
      });
    };

    window.addEventListener("keydown", handleKeydown);
    return () => {
      window.removeEventListener("keydown", handleKeydown);
    };
  }, []);

  useEffect(() => {
    if (screen !== "countdown") {
      return;
    }

    const timer = window.setTimeout(() => {
      if (countdownValue > 1) {
        setCountdownValue((current) => current - 1);
        return;
      }

      setScreen("fight");
    }, 900);

    return () => {
      window.clearTimeout(timer);
    };
  }, [countdownValue, screen]);

  useEffect(() => {
    if (screen !== "fight") {
      return;
    }

    const timer = window.setTimeout(() => {
      setScreen("live");
    }, 800);

    return () => {
      window.clearTimeout(timer);
    };
  }, [screen]);

  useEffect(() => {
    if (screen !== "live" || roundTime <= 0) {
      return;
    }

    const timer = window.setInterval(() => {
      setRoundTime((current) => Math.max(0, current - 1));
    }, 1000);

    return () => {
      window.clearInterval(timer);
    };
  }, [roundTime, screen]);

  useEffect(() => {
    if (screen === "live" && roundTime === 0) {
      setFinalScore(score);
      setEffects([]);
      setScreen("scoring");
    }
  }, [roundTime, score, screen]);

  const handleStart = useCallback(() => {
    playAudio(buttonAndPunchAudioRef.current, true);
    setSettingsOpen(false);
    setScreen("instructions");
  }, [playAudio]);

  const startConfiguredRound = useCallback(() => {
    setScore(0);
    setFinalScore(0);
    setEffects([]);
    setBagDepth(defaultDepth);
    setPunchMultiplier(defaultPunchDistance);
    setRoundTime(timerDuration);
    setCountdownValue(3);
    setSettingsOpen(false);
    setScreen("countdown");
  }, [defaultDepth, defaultPunchDistance, timerDuration]);

  const handleReadyToFight = useCallback(() => {
    playAudio(buttonAndPunchAudioRef.current, true);
    startConfiguredRound();
  }, [playAudio, startConfiguredRound]);

  const handlePlayAgain = useCallback(() => {
    playAudio(buttonAndPunchAudioRef.current, true);
    setSettingsOpen(false);
    setScreen("landing");
  }, [playAudio]);

  const handlePunch = useCallback((event: PunchHitEvent) => {
    if (screen !== "live" || roundTime <= 0) {
      return;
    }

    playAudio(buttonAndPunchAudioRef.current, true);

    const id = event.hand === "left"
      ? Date.now() + Math.floor(event.x * 1000)
      : Date.now() + Math.floor(event.y * 1000);
    const clampedX = Math.min(96, Math.max(4, event.x * 100));
    const clampedY = Math.min(90, Math.max(12, event.y * 100));

    setScore((current) => current + scorePerPunch);
    setEffects((current) => [...current, { id, x: clampedX, y: clampedY, points: scorePerPunch }]);

    window.setTimeout(() => {
      setEffects((current) => current.filter((item) => item.id !== id));
    }, 420);
  }, [playAudio, roundTime, scorePerPunch, screen]);

  const showGameplayFrame = screen === "countdown" || screen === "fight" || screen === "live";

  return (
    <main className="arcade-shell">
      {screen === "landing" && (
        <section className="menu-frame" style={{ backgroundImage: `url(${landingPageAsset})` }}>
          <button
            type="button"
            className="settings-button"
            aria-label="Open game settings"
            onClick={() => {
              playAudio(buttonAndPunchAudioRef.current, true);
              setSettingsOpen(true);
            }}
          >
            <span aria-hidden="true">⚙</span>
          </button>

          <button className="menu-button menu-button--start" type="button" onClick={handleStart}>
            <img src={startButtonAsset} alt="Start" />
          </button>

          {settingsOpen && (
            <div className="settings-overlay" role="dialog" aria-modal="true" aria-label="Game settings">
              <section className="settings-panel">
                <h2>Game Settings</h2>

                <label>
                  <span>Timer duration: {timerDuration}s</span>
                  <input
                    type="range"
                    min={10}
                    max={120}
                    step={5}
                    value={timerDuration}
                    onChange={(e) => setTimerDuration(Number(e.target.value))}
                  />
                </label>

                <label>
                  <span>Punch score: +{scorePerPunch}</span>
                  <input
                    type="range"
                    min={1}
                    max={50}
                    step={1}
                    value={scorePerPunch}
                    onChange={(e) => setScorePerPunch(Number(e.target.value))}
                  />
                </label>

                <label>
                  <span>Depth: {defaultDepth.toFixed(1)}</span>
                  <input
                    type="range"
                    min={-6}
                    max={-0.5}
                    step={0.1}
                    value={defaultDepth}
                    onChange={(e) => {
                      const value = Number(e.target.value);
                      setDefaultDepth(value);
                      setBagDepth(value);
                    }}
                  />
                </label>

                <label>
                  <span>Punch distance: {defaultPunchDistance.toFixed(0)}</span>
                  <input
                    type="range"
                    min={2}
                    max={30}
                    step={1}
                    value={defaultPunchDistance}
                    onChange={(e) => {
                      const value = Number(e.target.value);
                      setDefaultPunchDistance(value);
                      setPunchMultiplier(value);
                    }}
                  />
                </label>

                <button
                  type="button"
                  className="settings-close"
                  onClick={() => {
                    playAudio(buttonAndPunchAudioRef.current, true);
                    setSettingsOpen(false);
                  }}
                >
                  Done
                </button>
              </section>
            </div>
          )}
        </section>
      )}

      {screen === "instructions" && (
        <section className="menu-frame" style={{ backgroundImage: `url(${instructionPageAsset})` }}>
          <img src={instructionBannerAsset} alt="Instructions" className="instruction-banner" />
          <button className="menu-button menu-button--ready" type="button" onClick={handleReadyToFight}>
            <img src={readyButtonAsset} alt="Ready to fight" />
          </button>
        </section>
      )}

      {showGameplayFrame && (
        <section className="game-frame" style={{ backgroundImage: `url(${gameplayBgAsset})` }}>
          {screen === "live" && <Camera ref={handleVideoRef} />}
          {screen === "live" && (
            <PunchTarget
              pose={pose.frame.pose}
              onPunch={handlePunch}
              bagDepth={bagDepth}
              punchMultiplier={punchMultiplier}
            />
          )}

          {screen === "live" && (
            <>
              <header className="game-title" aria-label="Game title">
                PUNCH THE BAG
              </header>

              <div className="hud-row" aria-label="Round status">
                <section className="hud-card" style={{ backgroundImage: `url(${timePanelAsset})` }}>
                  <span className="hud-value">{String(roundTime).padStart(2, "0")}</span>
                </section>
                <section className="hud-card" style={{ backgroundImage: `url(${scorePanelAsset})` }}>
                  <span className="hud-value">{String(score).padStart(2, "0")}</span>
                </section>
              </div>

              {effects.map((effect) => (
                <div
                  key={effect.id}
                  className="hit-effect"
                  style={{ left: `${effect.x}%`, top: `${effect.y}%` }}
                  aria-hidden="true"
                >
                  <img src={powAsset} alt="" className="hit-effect__pow" />
                  <span className="hit-effect__score">+{effect.points}</span>
                </div>
              ))}
            </>
          )}

          {screen === "countdown" && (
            <div className="countdown-overlay" aria-live="polite">
              <img src={countdownPageAsset} alt="Countdown" className="countdown-bg" />
              <span className="countdown-digit">{countdownValue}</span>
            </div>
          )}

          {screen === "fight" && (
            <div className="fight-overlay" aria-live="polite">
              <img src={fightAsset} alt="Fight" />
            </div>
          )}

          {screen === "live" && (camera.error ?? pose.status.error) !== null && (
            <div className="status-line" aria-live="polite">
              {camera.error ?? pose.status.error}
            </div>
          )}
        </section>
      )}

      {screen === "scoring" && (
        <section className="menu-frame" style={{ backgroundImage: `url(${scoringPageAsset})` }}>
          <div className="final-score" aria-label="Final score">{String(finalScore).padStart(3, "0")}</div>
          <button className="menu-button menu-button--play-again" type="button" onClick={handlePlayAgain}>
            <img src={playAgainButtonAsset} alt="Play again" />
          </button>
        </section>
      )}
    </main>
  );
}

export default App;


import React, { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Bell,
  CheckCircle2,
  Flame,
  Flower2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Volume2,
  VolumeX,
  Wind,
} from "lucide-react";
import { UnverifiedImage } from "../components/UnverifiedImage";
import { type DailyProverb, loadDailyProverb } from "../data/contentService";
import {
  ZEN_BREATH_PATTERNS,
  ZEN_DURATIONS,
  ZEN_SCENES,
  computeBreathSnapshot,
  loadZenPrefs,
  saveZenPrefs,
  type BreathPatternId,
  type BreathSnapshot,
  type ZenDuration,
  type ZenSceneId,
} from "../data/zenSessionData";
import "@/src/styles/ZenScreen.css";

interface ZenScreenProps {
  currentUserEmail?: string;
  onBackToExperience: () => void;
  onGoToHome: () => void;
  onGoToMood?: () => void;
}

export const ZenScreen: React.FC<ZenScreenProps> = ({
  currentUserEmail,
  onBackToExperience,
  onGoToHome,
  onGoToMood,
}) => {
  const initialPrefs = loadZenPrefs(currentUserEmail);

  const [zenState, setZenState] = useState<"ready" | "active" | "completed">("ready");
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [sessionSeconds, setSessionSeconds] = useState<ZenDuration>(initialPrefs.duration);
  const [breathPattern, setBreathPattern] = useState<BreathPatternId>(initialPrefs.breathPattern);
  const [sceneId, setSceneId] = useState<ZenSceneId>(initialPrefs.sceneId);
  const [isLampLit, setIsLampLit] = useState<boolean>(initialPrefs.isLampLit);

  const [secondsRemaining, setSecondsRemaining] = useState<number>(initialPrefs.duration);
  const [isPaused, setIsPaused] = useState(false);
  const [isPageVisible, setIsPageVisible] = useState(
    () => (typeof document !== "undefined" ? document.visibilityState === "visible" : true),
  );
  const [breathSnapshot, setBreathSnapshot] = useState<BreathSnapshot>(() =>
    computeBreathSnapshot(0, initialPrefs.breathPattern),
  );
  const [dailyProverb, setDailyProverb] = useState<DailyProverb | null>(null);
  const [bellError, setBellError] = useState<string | null>(null);

  const accumulatedTimeRef = useRef(0);
  const sessionVersionRef = useRef(0);
  const completionChimePlayedRef = useRef(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bellAudioRef = useRef<HTMLAudioElement | null>(null);
  const bellContextRef = useRef<AudioContext | null>(null);

  const ambientContextRef = useRef<AudioContext | null>(null);
  const ambientMasterGainRef = useRef<GainNode | null>(null);
  const ambientNodesRef = useRef<Array<{ stop: () => void }>>([]);
  const ambientFadeTimerRef = useRef<number | null>(null);

  // Đồng bộ tùy chọn thiền khi đổi tài khoản
  useEffect(() => {
    const prefs = loadZenPrefs(currentUserEmail);
    setSessionSeconds(prefs.duration);
    setBreathPattern(prefs.breathPattern);
    setSceneId(prefs.sceneId);
    setIsLampLit(prefs.isLampLit);
    if (zenState === "ready") {
      setSecondsRemaining(prefs.duration);
      setBreathSnapshot(computeBreathSnapshot(0, prefs.breathPattern));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUserEmail]);

  // Lưu tùy chọn thiền theo tài khoản
  useEffect(() => {
    saveZenPrefs(currentUserEmail, {
      duration: sessionSeconds,
      breathPattern,
      sceneId,
      isLampLit,
    });
  }, [currentUserEmail, sessionSeconds, breathPattern, sceneId, isLampLit]);

  // Tải câu ca dao/tĩnh ngôn từ BE để gửi tặng khi kết thúc phiên thiền
  useEffect(() => {
    let active = true;
    void loadDailyProverb()
      .then((item) => {
        if (active) setDailyProverb(item);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const playSynthesizedBowlFallback = () => {
    const AudioCtx =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      throw new Error("Audio unavailable");
    }
    if (!bellContextRef.current || bellContextRef.current.state === "closed") {
      bellContextRef.current = new AudioCtx();
    }
    const ctx = bellContextRef.current;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }
    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(0.22, now + 0.04);
    masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 6.5);
    masterGain.connect(ctx.destination);

    const partials = [
      { freq: 216, gain: 0.42, decay: 6.5 },
      { freq: 432, gain: 0.24, decay: 4.8 },
      { freq: 648, gain: 0.14, decay: 3.4 },
      { freq: 864, gain: 0.07, decay: 2.2 },
    ];
    for (const part of partials) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(part.freq, now);
      gain.gain.setValueAtTime(part.gain, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + part.decay);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + part.decay);
    }
  };

  const playBowlBell = () => {
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    setBellError(null);
    try {
      if (!bellAudioRef.current) {
        bellAudioRef.current = new Audio("/audio/meditation-bowl.mp3");
      }
      const audio = bellAudioRef.current;
      audio.volume = 0.65;
      audio.currentTime = 0;
      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          try {
            playSynthesizedBowlFallback();
          } catch {
            setBellError("Chưa phát được tiếng chuông. Bạn có thể thử lại hoặc tiếp tục trong yên lặng.");
          }
        });
      }
    } catch {
      try {
        playSynthesizedBowlFallback();
      } catch {
        setBellError("Chưa phát được tiếng chuông. Bạn có thể thử lại hoặc tiếp tục trong yên lặng.");
      }
    }
  };

  const teardownAmbientImmediate = () => {
    if (ambientFadeTimerRef.current !== null) {
      window.clearTimeout(ambientFadeTimerRef.current);
      ambientFadeTimerRef.current = null;
    }
    for (const node of ambientNodesRef.current) {
      try {
        node.stop();
      } catch {
        // Ignore already stopped nodes.
      }
    }
    ambientNodesRef.current = [];
    ambientMasterGainRef.current = null;
    const ctx = ambientContextRef.current;
    ambientContextRef.current = null;
    if (ctx && ctx.state !== "closed") {
      void ctx.close().catch(() => {});
    }
  };

  const fadeOutAmbientSound = () => {
    const ctx = ambientContextRef.current;
    const gain = ambientMasterGainRef.current;
    if (!ctx || !gain || ctx.state === "closed") {
      teardownAmbientImmediate();
      return;
    }
    try {
      const now = ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
      gain.gain.linearRampToValueAtTime(0.0001, now + 0.35);
    } catch {
      teardownAmbientImmediate();
      return;
    }
    if (ambientFadeTimerRef.current !== null) {
      window.clearTimeout(ambientFadeTimerRef.current);
    }
    ambientFadeTimerRef.current = window.setTimeout(() => {
      teardownAmbientImmediate();
    }, 390);
  };

  const startAmbientSound = () => {
    if (ambientFadeTimerRef.current !== null) {
      window.clearTimeout(ambientFadeTimerRef.current);
      ambientFadeTimerRef.current = null;
    }
    if (ambientContextRef.current && ambientContextRef.current.state !== "closed") {
      const ctx = ambientContextRef.current;
      const gain = ambientMasterGainRef.current;
      if (ctx.state === "suspended") void ctx.resume().catch(() => {});
      if (gain) {
        try {
          const now = ctx.currentTime;
          gain.gain.cancelScheduledValues(now);
          gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
          gain.gain.linearRampToValueAtTime(0.08, now + 0.7);
        } catch {}
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      ambientContextRef.current = ctx;
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => {});
      }

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      masterGain.gain.linearRampToValueAtTime(0.08, ctx.currentTime + 0.8);
      masterGain.connect(ctx.destination);
      ambientMasterGainRef.current = masterGain;

      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let b0 = 0;
      let b1 = 0;
      let b2 = 0;
      for (let i = 0; i < bufferSize; i += 1) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99 * b0 + white * 0.05;
        b1 = 0.96 * b1 + white * 0.11;
        b2 = 0.86 * b2 + white * 0.25;
        output[i] = (b0 + b1 + b2) * 0.15;
      }

      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(320, ctx.currentTime);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.04, ctx.currentTime);

      noise.connect(filter);
      filter.connect(noiseGain);
      noiseGain.connect(masterGain);
      noise.start();

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const osc3 = ctx.createOscillator();
      const g1 = ctx.createGain();
      const g2 = ctx.createGain();
      const g3 = ctx.createGain();

      osc1.type = "sine";
      osc1.frequency.setValueAtTime(108, ctx.currentTime);
      g1.gain.setValueAtTime(0.03, ctx.currentTime);

      osc2.type = "sine";
      osc2.frequency.setValueAtTime(216.5, ctx.currentTime);
      g2.gain.setValueAtTime(0.02, ctx.currentTime);

      osc3.type = "sine";
      osc3.frequency.setValueAtTime(432, ctx.currentTime);
      g3.gain.setValueAtTime(0.008, ctx.currentTime);

      osc1.connect(g1);
      osc2.connect(g2);
      osc3.connect(g3);
      g1.connect(masterGain);
      g2.connect(masterGain);
      g3.connect(masterGain);

      osc1.start();
      osc2.start();
      osc3.start();

      ambientNodesRef.current = [noise, osc1, osc2, osc3];
    } catch {
      teardownAmbientImmediate();
    }
  };

  useEffect(() => {
    const handleVisibilityChange = () => {
      const visible = document.visibilityState === "visible";
      setIsPageVisible(visible);
      if (!visible) setIsPaused(true);
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  // Âm nền phát êm cả ở màn Ready khi người dùng chủ động bật để nghe thử ngay
  useEffect(() => {
    const shouldPlay =
      soundEnabled &&
      isPageVisible &&
      (zenState === "ready" || (zenState === "active" && !isPaused));
    if (shouldPlay) {
      startAmbientSound();
    } else {
      fadeOutAmbientSound();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soundEnabled, zenState, isPaused, isPageVisible]);

  // Cleanup toàn bộ âm thanh khi rời trang
  useEffect(() => {
    return () => {
      teardownAmbientImmediate();
      if (bellAudioRef.current) {
        bellAudioRef.current.pause();
        bellAudioRef.current = null;
      }
      if (bellContextRef.current && bellContextRef.current.state !== "closed") {
        void bellContextRef.current.close().catch(() => {});
        bellContextRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Timer & nhịp thở động
  useEffect(() => {
    if (zenState !== "active" || isPaused || !isPageVisible) return;

    const version = sessionVersionRef.current;
    const startedAt = performance.now();
    const previousTime = accumulatedTimeRef.current;

    const updateTimer = () => {
      const elapsedMs = previousTime + performance.now() - startedAt;
      const elapsedSec = Math.floor(elapsedMs / 1000);
      const remaining = Math.max(0, sessionSeconds - elapsedSec);

      setSecondsRemaining(remaining);
      setBreathSnapshot(computeBreathSnapshot(elapsedSec, breathPattern));

      if (remaining === 0) {
        if (!completionChimePlayedRef.current) {
          completionChimePlayedRef.current = true;
          if (soundEnabled) playBowlBell();
        }
        setZenState("completed");
      }
    };

    updateTimer();
    const timer = window.setInterval(updateTimer, 250);

    return () => {
      window.clearInterval(timer);
      if (sessionVersionRef.current === version) {
        accumulatedTimeRef.current = Math.min(
          sessionSeconds * 1000,
          previousTime + performance.now() - startedAt,
        );
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zenState, isPaused, isPageVisible, sessionSeconds, breathPattern, soundEnabled]);

  // Particle canvas — giữ refs ổn định để không teleport khi đổi pha thở
  const particlesRef = useRef<
    Array<{ x: number; y: number; z: number; speedZ: number; radius: number; opacity: number }>
  >([]);
  const particleAngleRef = useRef(0);
  const breathPhaseRef = useRef(breathSnapshot.phase);
  const isLampLitRef = useRef(isLampLit);

  useEffect(() => {
    breathPhaseRef.current = breathSnapshot.phase;
  }, [breathSnapshot.phase]);

  useEffect(() => {
    isLampLitRef.current = isLampLit;
  }, [isLampLit]);

  useEffect(() => {
    if (!isPageVisible) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let animationFrameId = 0;
    let width = (canvas.width = canvas.offsetWidth || 800);
    let height = (canvas.height = canvas.offsetHeight || 460);

    const resizeObserver = new ResizeObserver(() => {
      const nextW = canvas.offsetWidth;
      const nextH = canvas.offsetHeight;
      if (nextW > 0 && nextH > 0) {
        width = canvas.width = nextW;
        height = canvas.height = nextH;
      }
    });
    resizeObserver.observe(canvas);

    const particleCount = reducedMotion ? 22 : 52;
    if (particlesRef.current.length !== particleCount) {
      particlesRef.current = Array.from({ length: particleCount }, () => ({
        x: (Math.random() - 0.5) * 600,
        y: (Math.random() - 0.5) * 400,
        z: Math.random() * 800 + 100,
        speedZ: Math.random() * 0.6 + 0.2,
        radius: Math.random() * 1.9 + 1.1,
        opacity: Math.random() * 0.65 + 0.25,
      }));
    }
    const particles = particlesRef.current;

    const render = () => {
      ctx.clearRect(0, 0, width, height);
      const fov = 350;
      const centerX = width / 2;
      const centerY = height / 2;
      const currentLampLit = isLampLitRef.current;

      if (!reducedMotion && !isPaused) {
        particleAngleRef.current += 0.008;
      }

      for (const p of particles) {
        if (!reducedMotion && !isPaused) {
          p.z -= p.speedZ;
        }
        if (p.z <= 10) {
          p.z = 800;
          p.x = (Math.random() - 0.5) * 600;
          p.y = (Math.random() - 0.5) * 400;
        }
        const scale = fov / (fov + p.z);
        const projX = centerX + p.x * scale;
        const projY = centerY + p.y * scale;
        const projRadius = p.radius * scale * (currentLampLit ? 1.25 : 1);

        if (projX >= 0 && projX <= width && projY >= 0 && projY <= height) {
          ctx.beginPath();
          ctx.arc(projX, projY, Math.max(0.5, projRadius), 0, Math.PI * 2);
          ctx.fillStyle = currentLampLit
            ? `rgba(251, 191, 36, ${p.opacity * scale})`
            : `rgba(240, 224, 206, ${p.opacity * scale * 0.68})`;
          ctx.fill();
        }
      }

      if (!reducedMotion && !isPaused) {
        animationFrameId = requestAnimationFrame(render);
      }
    };

    render();
    return () => {
      resizeObserver.disconnect();
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
    };
  }, [reducedMotion, isPaused, isPageVisible]);

  const handleStartZen = () => {
    sessionVersionRef.current += 1;
    accumulatedTimeRef.current = 0;
    completionChimePlayedRef.current = false;
    setSecondsRemaining(sessionSeconds);
    setBreathSnapshot(computeBreathSnapshot(0, breathPattern));
    setIsPaused(false);
    setZenState("active");
    if (soundEnabled) playBowlBell();
  };

  const handleReset = () => {
    sessionVersionRef.current += 1;
    accumulatedTimeRef.current = 0;
    completionChimePlayedRef.current = false;
    setSecondsRemaining(sessionSeconds);
    setBreathSnapshot(computeBreathSnapshot(0, breathPattern));
    setIsPaused(false);
    setZenState("ready");
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}`;
  };

  const elapsedSeconds = sessionSeconds - secondsRemaining;
  const completedFullSession = secondsRemaining === 0;
  const activeScene = ZEN_SCENES.find((s) => s.id === sceneId) ?? ZEN_SCENES[0];

  return (
    <div className="screen-shell">
      <main className="page-container max-w-6xl py-5 sm:py-6 space-y-5">
        {/* 1. HEADER GỌN ĐỂ KHUNG THIỀN & NÚT BẮT ĐẦU NẰM TRỌN MÀN HÌNH ĐẦU TIÊN */}
        <header className="space-y-2">
          <nav aria-label="Đường dẫn" className="flex items-center gap-2 text-xs text-muted">
            <button
              type="button"
              onClick={onBackToExperience}
              className="hover:text-accent transition-colors cursor-pointer"
            >
              Trải nghiệm
            </button>
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="font-semibold text-accent">
              Không gian tĩnh tâm
            </span>
          </nav>

          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h1
              tabIndex={-1}
              className="font-display text-2xl sm:text-3xl font-semibold text-ink tracking-tight outline-none"
            >
              Thiền ngắn {sessionSeconds / 60} phút
            </h1>
            <p className="text-xs sm:text-sm text-muted">
              Chọn không gian, nhịp thở và dành vài phút lắng tâm cho chính mình.
            </p>
          </div>
        </header>

        {/* 2. THANH ĐIỀU KHIỂN ĐỒNG NHẤT (ĐỔI CẢNH NỀN + ÂM NỀN + CHUYỂN ĐỘNG + ÁNH NẾN) */}
        <div className="zen-control-strip">
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Chọn không gian nền">
            {ZEN_SCENES.map((scene) => (
              <button
                key={scene.id}
                type="button"
                aria-pressed={sceneId === scene.id}
                onClick={() => setSceneId(scene.id)}
                className={`zen-control-btn ${sceneId === scene.id ? "zen-control-btn--active" : ""}`}
              >
                <span>{scene.label}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-pressed={soundEnabled}
              onClick={() => setSoundEnabled((v) => !v)}
              className={`zen-control-btn ${soundEnabled ? "zen-control-btn--active" : ""}`}
            >
              {soundEnabled ? (
                <>
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  <span>Âm nền: Bật</span>
                </>
              ) : (
                <>
                  <VolumeX className="h-4 w-4 text-muted" aria-hidden="true" />
                  <span>Âm nền: Tắt</span>
                </>
              )}
            </button>

            <button
              type="button"
              aria-pressed={isLampLit}
              onClick={() => setIsLampLit((v) => !v)}
              className={`zen-control-btn ${isLampLit ? "zen-control-btn--active" : ""}`}
            >
              <Flame className="h-4 w-4" aria-hidden="true" />
              <span>{isLampLit ? "Ánh nến: Bật" : "Ánh nến: Tắt"}</span>
            </button>

            <button
              type="button"
              aria-pressed={reducedMotion}
              onClick={() => setReducedMotion((v) => !v)}
              className={`zen-control-btn ${reducedMotion ? "zen-control-btn--active" : ""}`}
            >
              <Wind className="h-4 w-4" aria-hidden="true" />
              <span>{reducedMotion ? "Chuyển động: Nhẹ" : "Chuyển động: Bật"}</span>
            </button>
          </div>
        </div>

        {/* 3. KHUNG THIỀN STUDIO 2 CỘT (ẢNH TRÁI THOÁNG ĐÃNG · ĐIỀU KHIỂN PHẢI) */}
        <section className="zen-studio" aria-label="Phiên thiền hơi thở">
          {/* Cột trái: Cảnh nền hoàn toàn thoáng, chỉ hiện vòng hơi thở mở khi đang thiền */}
          <div className="zen-viewport">
            {activeScene.verifiedRegistry ? (
              <UnverifiedImage
                src={activeScene.image}
                alt={activeScene.label}
                className="absolute inset-0 h-full w-full object-cover transition-all duration-1000"
                style={{
                  objectPosition: activeScene.objectPosition,
                  filter:
                    zenState === "active"
                      ? "brightness(0.88)"
                      : isLampLit
                        ? "brightness(1.03) saturate(1.06)"
                        : "none",
                }}
              />
            ) : (
              <img
                src={activeScene.image}
                alt={activeScene.label}
                className="absolute inset-0 h-full w-full object-cover transition-all duration-1000"
                style={{
                  objectPosition: activeScene.objectPosition,
                  filter:
                    zenState === "active"
                      ? "brightness(0.88)"
                      : isLampLit
                        ? "brightness(1.03) saturate(1.06)"
                        : "none",
                }}
              />
            )}

            <div className="zen-viewport__scrim" aria-hidden="true" />
            {isLampLit && <div className="zen-lamp-halo" aria-hidden="true" />}

            <canvas
              ref={canvasRef}
              className="pointer-events-none absolute inset-0 z-1 block h-full w-full"
            />

            <span className="zen-scene-caption">{activeScene.label}</span>

            {zenState === "active" && (
              <div className="zen-live-ring-wrap">
                <div className="relative flex h-40 w-40 items-center justify-center">
                  <div
                    className={`zen-breath-ring zen-breath-ring--${breathSnapshot.phase}`}
                    aria-hidden="true"
                  />
                  <div className="zen-live-ring-core text-center">
                    <div className="font-sans text-3xl font-semibold tabular-nums text-white">
                      {formatTime(secondsRemaining)}
                    </div>
                    <div className="mt-0.5 text-xs text-amber-100 tabular-nums">
                      {isPaused
                        ? "Tạm dừng"
                        : `${breathSnapshot.phaseRemaining}s · ${breathSnapshot.phaseDuration}s`}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Cột phải: Bảng thiết lập / điều khiển / tổng kết gọn gàng trên nền sáng/tối chuẩn */}
          <div className="zen-side-panel">
            {/* ================= READY ================= */}
            {zenState === "ready" && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-accent/25 bg-accent/10 text-accent">
                    <Flower2 className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-semibold text-ink">
                    Sẵn sàng cho {sessionSeconds / 60} phút an trú?
                  </h2>
                  <p className="text-sm text-muted leading-relaxed">
                    Thả lỏng đôi vai, nới lỏng cơ mặt và để hơi thở diễn ra tự nhiên.
                  </p>
                </div>

                <div className="space-y-3.5">
                  <div>
                    <span className="mb-1.5 block text-xs font-semibold text-ink">
                      Thời lượng
                    </span>
                    <div
                      role="radiogroup"
                      aria-label="Chọn thời lượng thiền"
                      className="zen-seg-group grid-cols-2 sm:grid-cols-4"
                    >
                      {ZEN_DURATIONS.map((seconds) => (
                        <button
                          key={seconds}
                          type="button"
                          role="radio"
                          aria-checked={sessionSeconds === seconds}
                          onClick={() => {
                            setSessionSeconds(seconds);
                            setSecondsRemaining(seconds);
                          }}
                          className={`zen-seg-btn ${sessionSeconds === seconds ? "zen-seg-btn--active" : ""}`}
                        >
                          {seconds / 60} phút
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <span className="mb-1.5 block text-xs font-semibold text-ink">
                      Nhịp thở gợi ý
                    </span>
                    <div
                      role="radiogroup"
                      aria-label="Chọn nhịp thở"
                      className="zen-seg-group grid-cols-1 sm:grid-cols-2"
                    >
                      {Object.values(ZEN_BREATH_PATTERNS).map((pattern) => (
                        <button
                          key={pattern.id}
                          type="button"
                          role="radio"
                          aria-checked={breathPattern === pattern.id}
                          onClick={() => {
                            setBreathPattern(pattern.id);
                            setBreathSnapshot(computeBreathSnapshot(0, pattern.id));
                          }}
                          className={`zen-seg-btn ${breathPattern === pattern.id ? "zen-seg-btn--active" : ""}`}
                        >
                          {pattern.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleStartZen}
                  className="tltl-btn-primary w-full"
                >
                  <span>Bắt đầu {sessionSeconds / 60} phút tĩnh tâm</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            )}

            {/* ================= ACTIVE ================= */}
            {zenState === "active" && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-accent/25 bg-accent/10 text-accent">
                    <Wind className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-semibold text-ink">
                    {isPaused ? "Phiên đang tạm dừng" : breathSnapshot.label}
                  </h2>
                  <p className="text-sm text-muted leading-relaxed">
                    {isPaused
                      ? "Bấm Tiếp tục bất cứ lúc nào bạn sẵn sàng trở lại."
                      : `Nhịp ${ZEN_BREATH_PATTERNS[breathPattern].label} — cứ thở thoải mái theo nhịp riêng của bạn.`}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isPaused || !isPageVisible}
                    onClick={playBowlBell}
                    className="tltl-btn-secondary disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    <Bell className="h-4 w-4 text-accent" aria-hidden="true" />
                    <span>Thỉnh chuông</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={isPaused}
                    onClick={() => setIsPaused((p) => !p)}
                    className="tltl-btn-secondary"
                  >
                    {isPaused ? (
                      <Play className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Pause className="h-4 w-4" aria-hidden="true" />
                    )}
                    <span>{isPaused ? "Tiếp tục" : "Tạm dừng"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setZenState("completed")}
                    className="tltl-btn-secondary"
                  >
                    <span>Kết thúc sớm</span>
                  </button>
                </div>

                {bellError && (
                  <p role="status" className="text-xs text-accent">
                    {bellError}
                  </p>
                )}
              </div>
            )}

            {/* ================= COMPLETED ================= */}
            {zenState === "completed" && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-semibold text-ink">
                    {completedFullSession
                      ? `Bạn đã trọn vẹn ${sessionSeconds / 60} phút an trú`
                      : "Bạn đã khép lại phiên tĩnh tâm"}
                  </h2>
                  <p className="text-sm text-muted">
                    Thời gian đã dành cho mình:{" "}
                    <strong className="tabular-nums text-ink">{formatTime(elapsedSeconds)}</strong>
                  </p>
                </div>

                {dailyProverb && (
                  <blockquote className="border-l-2 border-accent/60 pl-3.5 text-left">
                    <p className="font-serif italic text-sm text-ink leading-relaxed">
                      “{dailyProverb.content}”
                    </p>
                    {dailyProverb.source?.name && (
                      <footer className="mt-1 text-xs text-muted">
                        {dailyProverb.source.name}
                      </footer>
                    )}
                  </blockquote>
                )}

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onGoToMood || onGoToHome}
                    className="tltl-btn-primary flex-1"
                  >
                    <span>{onGoToMood ? "Ghi nhận cảm xúc ngay" : "Trở về Trang chủ"}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="tltl-btn-secondary"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>Phiên mới</span>
                  </button>
                </div>

                {onGoToMood && (
                  <div>
                    <button
                      type="button"
                      onClick={onGoToHome}
                      className="tltl-btn-ghost"
                    >
                      Trở về Trang chủ
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* 4. BA GỢI Ý NHẸ NHÀNG (KHÔNG ĐÁNH SỐ 01/02/03 KIỂU TEMPLATE) */}
        <section aria-label="Gợi ý khi tĩnh tâm" className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2 pb-4">
          <article className="zen-pillar-card">
            <span className="zen-pillar-icon" aria-hidden="true">
              <Flower2 className="h-4 w-4" />
            </span>
            <h2 className="font-display text-base font-semibold text-ink">
              Thả lỏng thân thể
            </h2>
            <p className="mt-1.5 text-sm text-muted leading-relaxed">
              Ngồi thẳng lưng tự nhiên, thả lỏng vai và khớp hàm để cơ thể nghỉ ngơi nhẹ nhàng.
            </p>
          </article>

          <article className="zen-pillar-card">
            <span className="zen-pillar-icon" aria-hidden="true">
              <Wind className="h-4 w-4" />
            </span>
            <h2 className="font-display text-base font-semibold text-ink">
              Nhận diện hơi thở
            </h2>
            <p className="mt-1.5 text-sm text-muted leading-relaxed">
              Chú ý luồng hơi đi vào và đi ra. Khi tâm trí xao động, nhẹ nhàng quay về hơi thở kế tiếp.
            </p>
          </article>

          <article className="zen-pillar-card">
            <span className="zen-pillar-icon" aria-hidden="true">
              <Sparkles className="h-4 w-4" />
            </span>
            <h2 className="font-display text-base font-semibold text-ink">
              Nuôi dưỡng bình an
            </h2>
            <p className="mt-1.5 text-sm text-muted leading-relaxed">
              Không cần ép mình ngừng suy nghĩ — chỉ cần ghi nhận và bao dung với trạng thái hiện tại.
            </p>
          </article>
        </section>
      </main>
    </div>
  );
};

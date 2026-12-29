import React, { useState, useRef, useEffect, useCallback } from "react";
import { ArrowLeft, Volume2, VolumeX } from "lucide-react";

export interface CelestialAuthLeftProps {
  onBack?: () => void;
  isSuccess?: boolean;
}

interface SmokeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  maxAlpha: number;
  age: number;
  maxAge: number;
  swayFreq: number;
  swayAmp: number;
  seed: number;
}

interface SparkParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
}

export const CelestialAuthLeft: React.FC<CelestialAuthLeftProps> = ({
  onBack,
  isSuccess = false,
}) => {
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false
  );

  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const parallaxRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 });
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sparksRef = useRef<SparkParticle[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);

  // Âm thanh an tĩnh 432Hz
  const [isAmbientPlaying, setIsAmbientPlaying] = useState(false);
  const ambientLoopRef = useRef<number | null>(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncPreference = () => setReducedMotion(mediaQuery.matches);
    syncPreference();
    mediaQuery.addEventListener("change", syncPreference);
    return () => mediaQuery.removeEventListener("change", syncPreference);
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    parallaxRef.current.targetX = Math.max(-1, Math.min(1, x));
    parallaxRef.current.targetY = Math.max(-1, Math.min(1, y));
    setParallax({ x, y });
  };

  const handleMouseLeave = () => {
    parallaxRef.current.targetX = 0;
    parallaxRef.current.targetY = 0;
    setParallax({ x: 0, y: 0 });
  };

  // Tương tác chạm phát hoa lửa
  const handleArtworkClick = (e: React.MouseEvent<HTMLElement>) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    const burst: SparkParticle[] = [];
    for (let i = 0; i < 22; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.8 + Math.random() * 2.8;
      burst.push({
        x: clickX,
        y: clickY,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.2,
        size: 1.2 + Math.random() * 2.0,
        life: 0,
        maxLife: 30 + Math.random() * 25,
      });
    }
    sparksRef.current.push(...burst);
  };

  const playHarmonicAmbientChime = useCallback(() => {
    try {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioContextClass) return;
      if (!audioContextRef.current) {
        audioContextRef.current = new AudioContextClass();
      }
      const ctx = audioContextRef.current;
      if (ctx.state === "suspended") {
        void ctx.resume();
      }
      const now = ctx.currentTime;
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.16, now);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 6.5);
      master.connect(ctx.destination);

      [432, 216, 864, 1296].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);
        const gains = [0.12, 0.08, 0.04, 0.02];
        gain.gain.setValueAtTime(gains[idx] || 0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 5.5 + idx * 0.3);
        osc.connect(gain);
        gain.connect(master);
        osc.start(now);
        osc.stop(now + 6.8);
      });
    } catch {}
  }, []);

  const toggleAmbientSound = useCallback(() => {
    if (isAmbientPlaying) {
      if (ambientLoopRef.current) {
        window.clearInterval(ambientLoopRef.current);
        ambientLoopRef.current = null;
      }
      setIsAmbientPlaying(false);
    } else {
      setIsAmbientPlaying(true);
      playHarmonicAmbientChime();
      ambientLoopRef.current = window.setInterval(() => {
        playHarmonicAmbientChime();
      }, 7500);
    }
  }, [isAmbientPlaying, playHarmonicAmbientChime]);

  useEffect(() => {
    return () => {
      if (ambientLoopRef.current) {
        window.clearInterval(ambientLoopRef.current);
        ambientLoopRef.current = null;
      }
      if (audioContextRef.current) {
        void audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
    };
  }, []);

  // Canvas render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let animId: number | null = null;
    let disposed = false;
    let width = (canvas.width = container.clientWidth);
    let height = (canvas.height = container.clientHeight);

    const lotusPetals = Array.from({ length: 6 }, () => ({
      x: Math.random() * 0.9,
      y: Math.random(),
      speedY: 0.00022 + Math.random() * 0.0003,
      speedX: 0.00012 + Math.random() * 0.0002,
      size: 4.5 + Math.random() * 3.5,
      rotation: Math.random() * Math.PI * 2,
      rotSpeed: (Math.random() - 0.5) * 0.008,
      swaySeed: Math.random() * 100,
    }));

    const sunlitMotes = Array.from({ length: 42 }, () => ({
      x: Math.random(),
      y: Math.random(),
      size: 0.8 + Math.random() * 1.2,
      speedY: 0.0002 + Math.random() * 0.00035,
      pulseSpeed: 0.0018 + Math.random() * 0.0028,
      seed: Math.random() * 100,
      baseAlpha: 0.25 + Math.random() * 0.45,
    }));

    const waterGlints = Array.from({ length: 12 }, () => ({
      xRel: 0.46 + Math.random() * 0.26,
      yRel: 0.62 + Math.random() * 0.16,
      width: 4 + Math.random() * 8,
      height: 1.0 + Math.random() * 1.0,
      pulseSpeed: 0.0025 + Math.random() * 0.0035,
      seed: Math.random() * 100,
    }));

    const smokePuffs: SmokeParticle[] = [];
    const teaSteam: {
      x: number;
      y: number;
      vx: number;
      vy: number;
      radius: number;
      alpha: number;
      maxAlpha: number;
      age: number;
      maxAge: number;
    }[] = [];

    const render = (now: number) => {
      animId = null;
      if (disposed || document.hidden) return;

      if (
        container &&
        (canvas.width !== container.clientWidth ||
          canvas.height !== container.clientHeight)
      ) {
        width = canvas.width = container.clientWidth;
        height = canvas.height = container.clientHeight;
      }

      parallaxRef.current.x +=
        (parallaxRef.current.targetX - parallaxRef.current.x) * 0.08;
      parallaxRef.current.y +=
        (parallaxRef.current.targetY - parallaxRef.current.y) * 0.08;

      const px = parallaxRef.current.x;
      const py = parallaxRef.current.y;
      const imgShiftX = px * -12;
      const imgShiftY = py * -8;

      ctx.clearRect(0, 0, width, height);

      const imgNativeW = 1376;
      const imgNativeH = 768;
      const scale = Math.max(width / imgNativeW, height / imgNativeH);
      const imgOffsetX = (width - imgNativeW * scale) * 0.32;
      const imgOffsetY = (height - imgNativeH * scale) * 0.5;

      // 1. Ánh nắng ban mai
      const sunX = imgOffsetX + 850 * scale + imgShiftX;
      const sunY = imgOffsetY + 320 * scale + imgShiftY;
      const sunBreathe = 0.88 + 0.12 * Math.sin(now * 0.0008);

      ctx.save();
      const sunGlow = ctx.createRadialGradient(
        sunX,
        sunY,
        0,
        sunX,
        sunY,
        260 * scale
      );
      sunGlow.addColorStop(0, `rgba(255, 245, 215, ${0.18 * sunBreathe})`);
      sunGlow.addColorStop(0.4, `rgba(255, 220, 150, ${0.08 * sunBreathe})`);
      sunGlow.addColorStop(1, "rgba(255, 200, 100, 0)");
      ctx.fillStyle = sunGlow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 260 * scale, 0, Math.PI * 2);
      ctx.fill();

      const rayAngle = -0.58 + Math.sin(now * 0.0005) * 0.02;
      ctx.beginPath();
      ctx.moveTo(sunX, sunY);
      ctx.lineTo(
        sunX + Math.cos(rayAngle - 0.2) * 500 * scale,
        sunY + Math.sin(rayAngle - 0.2) * 500 * scale
      );
      ctx.lineTo(
        sunX + Math.cos(rayAngle + 0.2) * 500 * scale,
        sunY + Math.sin(rayAngle + 0.2) * 500 * scale
      );
      ctx.closePath();
      const rayGrad = ctx.createRadialGradient(
        sunX,
        sunY,
        0,
        sunX,
        sunY,
        500 * scale
      );
      rayGrad.addColorStop(0, `rgba(255, 250, 225, ${0.12 * sunBreathe})`);
      rayGrad.addColorStop(0.5, `rgba(255, 230, 160, ${0.04 * sunBreathe})`);
      rayGrad.addColorStop(1, "rgba(255, 230, 160, 0)");
      ctx.fillStyle = rayGrad;
      ctx.fill();
      ctx.restore();

      // 2. Gợn sóng lấp lánh trên hồ
      ctx.save();
      waterGlints.forEach((glint) => {
        const gx =
          imgOffsetX + glint.xRel * imgNativeW * scale + imgShiftX * 0.5;
        const gy =
          imgOffsetY + glint.yRel * imgNativeH * scale + imgShiftY * 0.5;
        if (gx < -20 || gx > width + 20 || gy < -20 || gy > height + 20) return;

        const pulse = 0.5 + 0.5 * Math.sin(now * glint.pulseSpeed + glint.seed);
        if (pulse < 0.35) return;

        const glintAlpha = (pulse - 0.35) * 0.45;
        ctx.beginPath();
        ctx.ellipse(
          gx,
          gy,
          glint.width * scale * pulse,
          glint.height * scale,
          0,
          0,
          Math.PI * 2
        );
        ctx.fillStyle = `rgba(255, 255, 240, ${glintAlpha})`;
        ctx.shadowColor = "#fef08a";
        ctx.shadowBlur = 3 * scale;
        ctx.fill();
      });
      ctx.restore();

      // 3. Khói trầm hữu cơ từ Lư Hương
      const censerMouthX = imgOffsetX + 368 * scale + imgShiftX;
      const censerMouthY = imgOffsetY + 468 * scale + imgShiftY;

      if (Math.random() < 0.6) {
        smokePuffs.push({
          x: censerMouthX + (Math.random() - 0.5) * 5 * scale,
          y: censerMouthY - 4 * scale,
          vx: (Math.random() - 0.5) * 0.12,
          vy: -(0.75 + Math.random() * 0.45) * scale,
          radius: 3.0 * scale,
          maxRadius: (18 + Math.random() * 16) * scale,
          alpha: 0,
          maxAlpha: 0.18 + Math.random() * 0.12,
          age: 0,
          maxAge: 240 + Math.random() * 80,
          swayFreq: 0.0016 + Math.random() * 0.0008,
          swayAmp: 0.45 + Math.random() * 0.35,
          seed: Math.random() * 100,
        });
      }

      ctx.save();
      for (let i = smokePuffs.length - 1; i >= 0; i--) {
        const p = smokePuffs[i];
        p.age++;
        if (p.age >= p.maxAge) {
          smokePuffs.splice(i, 1);
          continue;
        }

        const prog = p.age / p.maxAge;
        const naturalSway =
          Math.sin(now * p.swayFreq + p.seed + p.y * 0.008) *
          p.swayAmp *
          (1 + prog * 1.5) *
          scale;

        p.x += p.vx + naturalSway;
        p.y += p.vy;
        p.radius =
          3.0 * scale + (p.maxRadius - 3.0 * scale) * Math.pow(prog, 0.65);

        if (prog < 0.2) {
          p.alpha = (prog / 0.2) * p.maxAlpha;
        } else {
          p.alpha = Math.max(0, (1 - (prog - 0.2) / 0.8) * p.maxAlpha);
        }

        const smokeGrad = ctx.createRadialGradient(
          p.x,
          p.y,
          0,
          p.x,
          p.y,
          p.radius
        );
        smokeGrad.addColorStop(0, `rgba(248, 246, 242, ${p.alpha})`);
        smokeGrad.addColorStop(
          0.45,
          `rgba(240, 236, 230, ${p.alpha * 0.55})`
        );
        smokeGrad.addColorStop(
          0.85,
          `rgba(235, 230, 222, ${p.alpha * 0.15})`
        );
        smokeGrad.addColorStop(1, "rgba(230, 225, 218, 0)");

        ctx.fillStyle = smokeGrad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 4. Hơi nước chén trà
      const teaCupX = imgOffsetX + 505 * scale + imgShiftX;
      const teaCupY = imgOffsetY + 620 * scale + imgShiftY;

      if (Math.random() < 0.3) {
        teaSteam.push({
          x: teaCupX + (Math.random() - 0.5) * 4 * scale,
          y: teaCupY - 2 * scale,
          vx: (Math.random() - 0.5) * 0.1,
          vy: -(0.55 + Math.random() * 0.3) * scale,
          radius: 1.8 * scale,
          alpha: 0,
          maxAlpha: 0.16 + Math.random() * 0.1,
          age: 0,
          maxAge: 70 + Math.random() * 30,
        });
      }

      ctx.save();
      for (let t = teaSteam.length - 1; t >= 0; t--) {
        const tp = teaSteam[t];
        tp.age++;
        if (tp.age >= tp.maxAge) {
          teaSteam.splice(t, 1);
          continue;
        }
        const prog = tp.age / tp.maxAge;
        tp.x += tp.vx + Math.sin(now * 0.003 + tp.age * 0.05) * 0.2 * scale;
        tp.y += tp.vy;
        tp.alpha = (1 - prog) * tp.maxAlpha;

        const steamGrad = ctx.createRadialGradient(
          tp.x,
          tp.y,
          0,
          tp.x,
          tp.y,
          tp.radius * (1 + prog * 2.0)
        );
        steamGrad.addColorStop(0, `rgba(255, 255, 255, ${tp.alpha})`);
        steamGrad.addColorStop(1, "rgba(255, 255, 255, 0)");

        ctx.fillStyle = steamGrad;
        ctx.beginPath();
        ctx.arc(tp.x, tp.y, tp.radius * (1 + prog * 2.0), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 5. Cánh sen rơi
      ctx.save();
      lotusPetals.forEach((petal) => {
        petal.y += petal.speedY;
        petal.x +=
          petal.speedX + Math.sin(now * 0.0014 + petal.swaySeed) * 0.00025;
        petal.rotation += petal.rotSpeed;

        if (petal.y > 1.05) {
          petal.y = -0.05;
          petal.x = Math.random() * 0.85;
        }
        if (petal.x > 1.05) petal.x = -0.05;

        const drawX = petal.x * width + imgShiftX * 0.6;
        const drawY = petal.y * height + imgShiftY * 0.6;

        if (drawX < -20 || drawX > width + 20 || drawY < -20 || drawY > height + 20)
          return;

        ctx.save();
        ctx.translate(drawX, drawY);
        ctx.rotate(petal.rotation);

        ctx.beginPath();
        ctx.moveTo(0, -petal.size * scale);
        ctx.bezierCurveTo(
          petal.size * 0.5 * scale,
          -petal.size * 0.3 * scale,
          petal.size * 0.55 * scale,
          petal.size * 0.5 * scale,
          0,
          petal.size * scale
        );
        ctx.bezierCurveTo(
          -petal.size * 0.55 * scale,
          petal.size * 0.5 * scale,
          -petal.size * 0.5 * scale,
          -petal.size * 0.3 * scale,
          0,
          -petal.size * scale
        );

        const petalGrad = ctx.createLinearGradient(
          0,
          -petal.size * scale,
          0,
          petal.size * scale
        );
        petalGrad.addColorStop(0, "rgba(255, 200, 210, 0.55)");
        petalGrad.addColorStop(0.6, "rgba(255, 235, 240, 0.45)");
        petalGrad.addColorStop(1, "rgba(255, 255, 255, 0.65)");
        ctx.fillStyle = petalGrad;
        ctx.shadowColor = "rgba(255, 192, 203, 0.5)";
        ctx.shadowBlur = 4 * scale;
        ctx.fill();
        ctx.restore();
      });
      ctx.restore();

      // 6. Bụi nắng mai
      const dustShiftX = px * 20;
      const dustShiftY = py * 16;

      ctx.save();
      sunlitMotes.forEach((mote) => {
        mote.y -= mote.speedY;
        mote.x += Math.sin(now * 0.0008 + mote.seed) * 0.0002;
        if (mote.y < -0.05) {
          mote.y = 1.05;
          mote.x = Math.random();
        }

        const moteDrawX = mote.x * width + dustShiftX;
        const moteDrawY = mote.y * height + dustShiftY;

        if (
          moteDrawX < -10 ||
          moteDrawX > width + 10 ||
          moteDrawY < -10 ||
          moteDrawY > height + 10
        )
          return;

        const pulse = 0.5 + 0.5 * Math.sin(now * mote.pulseSpeed + mote.seed);
        const moteAlpha = mote.baseAlpha * pulse * 0.65;

        ctx.beginPath();
        ctx.arc(moteDrawX, moteDrawY, mote.size * scale, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 245, 210, ${moteAlpha})`;
        ctx.shadowColor = "rgba(254, 240, 138, 0.5)";
        ctx.shadowBlur = 2 * scale;
        ctx.fill();
      });
      ctx.restore();

      // 7. Hoa lửa khi click
      for (let j = sparksRef.current.length - 1; j >= 0; j--) {
        const s = sparksRef.current[j];
        s.life++;
        if (s.life >= s.maxLife) {
          sparksRef.current.splice(j, 1);
          continue;
        }
        s.x += s.vx;
        s.y += s.vy;
        const sProgress = s.life / s.maxLife;
        const sAlpha = (1 - sProgress) * 0.85;

        ctx.save();
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, ${220 - sProgress * 50}, 110, ${sAlpha})`;
        ctx.shadowColor = "#f59e0b";
        ctx.shadowBlur = 4;
        ctx.fill();
        ctx.restore();
      }

      animId = requestAnimationFrame(render);
    };

    const handleVisibilityChange = () => {
      if (!document.hidden && !disposed && animId === null) {
        animId = requestAnimationFrame(render);
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    animId = requestAnimationFrame(render);

    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (animId !== null) cancelAnimationFrame(animId);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="split-login-left relative flex flex-col justify-end select-none bg-stone-950 overflow-hidden cursor-pointer"
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      onClick={handleArtworkClick}
      role="region"
      aria-label="Cột nghệ thuật văn hóa tâm linh Việt"
    >
      {/* Cụm Điều hướng & Nhận diện Thương hiệu Logo Lư Hương Thuần Việt */}
      <div className="absolute top-5 left-5 z-30 flex items-center gap-2.5">
        {onBack && !isSuccess && (
          <button
            type="button"
            onClick={onBack}
            className="split-back-btn shrink-0"
            title="Quay lại"
            aria-label="Quay lại"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}

        {!isSuccess && (
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-stone-950/50 hover:bg-stone-950/70 backdrop-blur-md border border-amber-400/35 shadow-lg select-none transition-all">
            <img
              src="/logo.png"
              alt="Logo Lư Hương"
              className="w-5 h-5 object-contain shrink-0 drop-shadow-sm"
            />
            <div className="flex flex-col leading-none">
              <span className="font-serif text-xs font-bold text-amber-100 tracking-wide">
                Tin Lắm Tâm Linh
              </span>
              <span className="text-[9px] text-amber-300/80 font-serif italic mt-0.5">
                Vạn sự tùy duyên
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Nút Bật/Tắt Âm Thanh An Tĩnh 432Hz */}
      {!isSuccess && (
        <div className="absolute bottom-5 left-5 z-30">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleAmbientSound();
            }}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full border backdrop-blur-md text-xs font-serif shadow-lg transition-all cursor-pointer select-none ${
              isAmbientPlaying
                ? "bg-stone-950/80 border-amber-400/60 text-amber-100 shadow-[0_0_15px_rgba(251,191,36,0.25)]"
                : "bg-stone-950/50 hover:bg-stone-950/75 border-amber-400/25 text-amber-200/80 hover:text-amber-100"
            }`}
            title={
              isAmbientPlaying
                ? "Tắt âm thanh an tĩnh"
                : "Bật âm thanh thiền tự (Chuông bát 432Hz)"
            }
            aria-label="Bật tắt âm thanh thiền tự"
          >
            {isAmbientPlaying ? (
              <>
                <Volume2 className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                <span>Âm thanh an tĩnh</span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5 text-stone-400" />
                <span>Âm thanh an tĩnh</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Lớp sương hoàng kim điện ảnh mở ra khi đăng nhập thành công */}
      {isSuccess && (
        <div className="absolute inset-0 bg-gradient-to-t from-amber-950/40 via-amber-900/10 to-transparent pointer-events-none z-20 animate-fade-in duration-1000" />
      )}

      {/* Bức tranh Chốn Thiền Tự Thuần Việt với hiệu ứng Parallax 2.5D */}
      <img
        src="/images/login-vietnamese-sanctuary.jpg"
        alt="Chốn Thiền Tự Thuần Việt - Tin Lắm Tâm Linh"
        fetchPriority="high"
        style={{
          transform: isSuccess
            ? "scale(1.15) translate3d(0, -12px, 0)"
            : reducedMotion
              ? "scale(1.02)"
              : `scale(1.02) translate3d(${parallax.x * -6}px, ${parallax.y * -4}px, 0)`,
          transition: isSuccess
            ? "transform 4.5s cubic-bezier(0.16, 1, 0.3, 1)"
            : reducedMotion
              ? "none"
              : "transform 0.18s cubic-bezier(0.2, 0.8, 0.3, 1)",
        }}
        className={`absolute inset-0 w-full h-full object-cover object-[32%_center] pointer-events-none will-change-transform ${
          isSuccess ? "filter brightness(1.08)" : ""
        }`}
      />

      {/* Canvas khói nhang động bốc lên từ Lư Hương đồng */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none z-20"
        aria-hidden="true"
      />
    </div>
  );
};

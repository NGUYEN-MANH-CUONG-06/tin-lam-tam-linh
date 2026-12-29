import { useVerificationWait } from "../hooks/useVerificationWait";
import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  Lock,
  Mail,
  Eye,
  EyeOff,
  Sparkles,
  LogIn,
  Loader2,
  Volume2,
  VolumeX,
  Bell,
  ArrowLeft,
  ArrowRight,
} from "lucide-react";
import { loginAccount, loginWithGoogle, requestEmailVerification, verifyRegistrationEmail, UserProfile } from "../data/authService";
import "../styles/LoginScreen.css";
import { toast } from "../components/ui/Toast";

interface GoogleCredentialResponse {
  credential: string;
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: {
            client_id: string;
            callback: (response: GoogleCredentialResponse) => void;
            ux_mode?: "popup" | "redirect";
            auto_select?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              type?: "standard";
              theme?: "outline" | "filled_blue" | "filled_black";
              size?: "large" | "medium" | "small";
              text?: "signin_with" | "signup_with" | "continue_with" | "signin";
              shape?: "rectangular" | "pill" | "circle" | "square";
              logo_alignment?: "left" | "center";
              width?: number;
              locale?: string;
            },
          ) => void;
          prompt?: (callback?: (notification: { isNotDisplayed: () => boolean; isSkippedMoment: () => boolean }) => void) => void;
        };
      };
    };
  }
}

function loadGoogleIdentityScript(): Promise<void> {
  if (window.google?.accounts.id) return Promise.resolve();

  return new Promise((resolve, reject) => {
    let script = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client?hl=vi"]',
    );
    if (!script) {
      script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client?hl=vi";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
    script.addEventListener("load", () => resolve(), { once: true });
    script.addEventListener("error", () => reject(new Error("Google Sign-In could not load")), { once: true });
  });
}

type GoogleButtonState = "loading" | "ready" | "missing-config" | "load-error";

let initializedGoogleClientId: string | null = null;
let activeGoogleCredentialHandler: ((credential: string) => void) | null = null;

export interface LoginScreenProps {
  onBack?: () => void;
  onSuccess: (name?: string, email?: string, role?: string, userId?: string) => void | Promise<void>;
  onGoToRegister: () => void;
  onGoToForgotPassword?: () => void;
  onImmersiveChange?: (immersive: boolean) => void;
  pendingSignalMood?: string;
}

type AuthState = "idle" | "submitting" | "success" | "error";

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
  swirlSpeed: number;
  seed: number;
  shade: number;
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

const REMEMBERED_EMAIL_KEY = "tltl_remembered_email";

function syncRememberedEmail(email: string, remember: boolean) {
  try {
    if (remember && email.trim()) localStorage.setItem(REMEMBERED_EMAIL_KEY, email.trim());
    else localStorage.removeItem(REMEMBERED_EMAIL_KEY);
  } catch {
    // Sign-in can continue when browser storage is disabled.
  }
}

const ZEN_BLESSINGS = [
  "Thân tâm thanh tịnh, vạn sự tùy duyên.",
  "Một niệm an lành, hóa giải âu lo.",
  "Hít vào tĩnh lặng, thở ra an nhiên.",
  "Gieo mầm bình an, gặt điều may mắn.",
  "Lắng lòng chiêm nghiệm, mọi sự hanh thông.",
];

const getTimeBasedGreeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "Chào buổi sáng, mong bạn khởi đầu ngày mới an lành.";
  if (hour < 18) return "Chào buổi chiều, dành một phút để lắng lại nhé.";
  return "Chào buổi tối, chúc bạn một khoảng nghỉ bình yên.";
};

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onBack,
  onSuccess,
  onGoToRegister,
  onGoToForgotPassword,
  onImmersiveChange,
  pendingSignalMood,
}) => {
  const {remaining, startWait, resetWait} = useVerificationWait();
  const [resending, setResending] = useState(false);
  const [verificationNote, setVerificationNote] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberEmail, setRememberEmail] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [emailVerificationPending, setEmailVerificationPending] = useState(false);
  const [emailVerificationCode, setEmailVerificationCode] = useState("");
  const [authState, setAuthState] = useState<AuthState>("idle");
  const [authenticatedUser, setAuthenticatedUser] = useState<UserProfile | null>(null);
  const [googleButtonState, setGoogleButtonState] = useState<GoogleButtonState>("loading");
  const googleButtonRef = useRef<HTMLDivElement | null>(null);
  const googleLoginHandlerRef = useRef<(credential: string) => void>(() => {});

  // Nghi thức thỉnh chuông an định tâm hồn
  const [zenBlessing, setZenBlessing] = useState<string | null>(null);
  const [isRinging, setIsRinging] = useState(false);
  const blessingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Chỉ khi người dùng CHỦ ĐỘNG CLICK / CHẠM thì nhang mới châm lửa
  const [isIncenseLit, setIsIncenseLit] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const [reducedMotion, setReducedMotion] = useState(() =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    );

    const syncPreference = () => {
      setReducedMotion(mediaQuery.matches);
    };

    syncPreference();
    mediaQuery.addEventListener("change", syncPreference);

    return () => {
      mediaQuery.removeEventListener("change", syncPreference);
    };
  }, []);

  const isSubmitting = authState === "submitting";
  const isSuccess = authState === "success";
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || "";

  const handleGoogleCredential = useCallback(async (credential: string) => {
    if (isSubmitting || isSuccess) return;
    setErrorMessage("");
    setAuthState("submitting");
    onImmersiveChange?.(false);

    const result = await loginWithGoogle(credential, rememberEmail);
    if (!result.success) {
      setAuthState("error");
      const gFailMsg = result.error || "Chưa đăng nhập được bằng Google. Vui lòng thử lại.";
      setErrorMessage(gFailMsg);
      return;
    }

    syncRememberedEmail(result.user.email, rememberEmail);
    await onSuccess(result.user.name, result.user.email, result.user.role, result.user.id);
    setAuthState("idle");
  }, [isSubmitting, isSuccess, onImmersiveChange, onSuccess, rememberEmail]);

  googleLoginHandlerRef.current = (credential) => {
    void handleGoogleCredential(credential);
  };

  const handleFallbackGoogleAuth = useCallback(() => {
    setErrorMessage("");
    setAuthState("error");
    onImmersiveChange?.(false);
    setErrorMessage("Đăng nhập Google chưa hoàn tất xác thực. Hãy thử lại hoặc đăng nhập bằng email và mật khẩu.");
  }, [onImmersiveChange]);

  const handleGoogleClick = useCallback(() => {
    if (isSubmitting || isSuccess) return;

    const gisBtn = googleButtonRef.current?.querySelector<HTMLElement>(
      'div[role="button"], button'
    );
    if (gisBtn) {
      gisBtn.click();
      return;
    }

    if (window.google?.accounts.id && googleClientId) {
      try {
        window.google.accounts.id.prompt?.((notification) => {
          if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
            void handleFallbackGoogleAuth();
          }
        });
        return;
      } catch {}
    }

    void handleFallbackGoogleAuth();
  }, [googleClientId, handleFallbackGoogleAuth, isSubmitting, isSuccess]);

  useEffect(() => {
    if (!googleClientId) {
      setGoogleButtonState("missing-config");
      return;
    }

    let cancelled = false;
    let disposeButton = () => {};
    const credentialHandler = (credential: string) => {
      googleLoginHandlerRef.current(credential);
    };
    activeGoogleCredentialHandler = credentialHandler;
    setGoogleButtonState("loading");
    loadGoogleIdentityScript()
      .then(() => {
        if (cancelled || !googleButtonRef.current || !window.google?.accounts.id) return;
        if (initializedGoogleClientId !== googleClientId) {
          window.google.accounts.id.initialize({
            client_id: googleClientId,
            callback: (response) => {
              if (response.credential) activeGoogleCredentialHandler?.(response.credential);
            },
            ux_mode: "popup",
          });
          initializedGoogleClientId = googleClientId;
        }
        const host = googleButtonRef.current;
        const identity = window.google.accounts.id;
        let previousWidth = 0;
        let frame = 0;
        const draw = () => {
          const width = Math.min(400, host.clientWidth);
          if (cancelled || !width || width === previousWidth) return;
          previousWidth = width;
          try {
            host.replaceChildren();
            identity.renderButton(host, {
              type: "standard",
              theme: "outline",
              size: "large",
              text: "continue_with",
              shape: "rectangular",
              logo_alignment: "left",
              width,
              locale: "vi",
            });
            setGoogleButtonState("ready");
          } catch {
            disposeButton();
            host.replaceChildren();
            setGoogleButtonState("load-error");
          }
        };
        const schedule = () => {
          cancelAnimationFrame(frame);
          frame = requestAnimationFrame(draw);
        };
        const observer = typeof ResizeObserver === "function" ? new ResizeObserver(schedule) : null;
        if (observer) observer.observe(host);
        else window.addEventListener("resize", schedule);
        disposeButton = () => {
          observer?.disconnect();
          window.removeEventListener("resize", schedule);
          cancelAnimationFrame(frame);
        };
        schedule();
      })
      .catch(() => {
        if (!cancelled) setGoogleButtonState("load-error");
      });

    return () => {
      cancelled = true;
      disposeButton();
      if (activeGoogleCredentialHandler === credentialHandler) {
        activeGoogleCredentialHandler = null;
      }
    };
  }, []);

  const [canLightIncense, setCanLightIncense] = useState(false);

  useEffect(() => {
    setCanLightIncense(false);

    if (!isSuccess) return;

    const timer = window.setTimeout(() => {
      setCanLightIncense(true);
    }, 5000);

    return () => window.clearTimeout(timer);
  }, [isSuccess]);

  // Quản lý timers & cleanup
  const timeoutRefs = useRef<ReturnType<typeof setTimeout>[]>([]);
  const hasCompletedRef = useRef(false);

  // Hạt tia lửa bùng nổ khi châm nhang (Ignition sparks)
  const sparksRef = useRef<SparkParticle[]>([]);

  // Refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const leftSectionRef = useRef<HTMLElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      const audio = audioElementRef.current;
      audioElementRef.current = null;

      if (audio) {
        audio.pause();
      }

      const audioContext = audioCtxRef.current;
      audioCtxRef.current = null;

      if (audioContext && audioContext.state !== "closed") {
        audioContext.close().catch(() => {});
      }
    };
  }, []);

  // Parallax 2.5D tương tác theo góc nhìn chuột
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const parallaxRef = useRef({ x: 0, y: 0, targetX: 0, targetY: 0 });

  const handleMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    if (reducedMotion || document.hidden) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    parallaxRef.current.targetX = x;
    parallaxRef.current.targetY = y;
    setParallax({ x, y });
  };

  const handleMouseLeave = () => {
    parallaxRef.current.targetX = 0;
    parallaxRef.current.targetY = 0;
    setParallax({ x: 0, y: 0 });
  };

  useEffect(() => {
    if (!reducedMotion) return;

    parallaxRef.current = {
      x: 0,
      y: 0,
      targetX: 0,
      targetY: 0,
    };

    setParallax({ x: 0, y: 0 });
  }, [reducedMotion]);

  // Khôi phục email gợi ý (không tự bật duy trì phiên để bảo vệ tài khoản khi đóng trình duyệt)
  useEffect(() => {
    try {
      const savedEmail = localStorage.getItem(REMEMBERED_EMAIL_KEY);
      if (savedEmail) {
        setIdentifier(savedEmail);
      }
    } catch {}
  }, []);

  // Bật chế độ không gian nhập vai toàn màn hình (Ẩn Header web chung để không gian tĩnh lặng, không xao nhãng)
  useEffect(() => {
    onImmersiveChange?.(true);
    return () => {
      timeoutRefs.current.forEach((id) => clearTimeout(id));
      timeoutRefs.current = [];
      onImmersiveChange?.(false);
    };
  }, [onImmersiveChange]);

  // Âm thanh chuông bát thiền cổ (Tibetan Singing Bowl) ngân vang 432Hz
  const playSynthesizedBell = (ctx: AudioContext, now: number) => {
    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(0.32, now);
    masterGain.connect(ctx.destination);

    const bellFrequencies = [432, 864, 1296, 216];
    const bellGains = [0.2, 0.1, 0.05, 0.14];

    bellFrequencies.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq + (Math.random() - 0.5) * 1.5, now);

      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(bellGains[idx], now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 12.0);

      osc.connect(gain);
      gain.connect(masterGain);

      osc.start(now);
      osc.stop(now + 12.5);
    });

    const strike2 = now + 2.8;
    const bell2Freqs = [540, 1080, 270];
    bell2Freqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, strike2);

      gain.gain.setValueAtTime(0, strike2);
      gain.gain.linearRampToValueAtTime(0.08 / (idx + 1), strike2 + 0.07);
      gain.gain.exponentialRampToValueAtTime(0.0001, strike2 + 9.0);

      osc.connect(gain);
      gain.connect(masterGain);

      osc.start(strike2);
      osc.stop(strike2 + 9.5);
    });

    const droneOsc = ctx.createOscillator();
    const droneGain = ctx.createGain();
    const droneFilter = ctx.createBiquadFilter();

    droneOsc.type = "triangle";
    droneOsc.frequency.setValueAtTime(108, now);
    droneFilter.type = "lowpass";
    droneFilter.frequency.setValueAtTime(260, now);

    droneGain.gain.setValueAtTime(0, now);
    droneGain.gain.linearRampToValueAtTime(0.06, now + 1.2);
    droneGain.gain.setValueAtTime(0.06, now + 7.5);
    droneGain.gain.linearRampToValueAtTime(0, now + 11.0);

    droneOsc.connect(droneFilter);
    droneFilter.connect(droneGain);
    droneGain.connect(masterGain);

    droneOsc.start(now);
    droneOsc.stop(now + 11.5);
  };

  const startWebAudioFallback = () => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === "suspended") {
        ctx.resume();
      }
      audioCtxRef.current = ctx;
      playSynthesizedBell(ctx, ctx.currentTime);
    } catch {}
  };

  const playZenBellSound = () => {
    if (isMuted) return;

    try {
      const audio = new Audio("/audio/meditation-bowl.mp3");
      audio.volume = 0.9;
      audio.muted = isMuted;
      audioElementRef.current = audio;

      const playPromise = audio.play();
      if (playPromise !== undefined) {
        playPromise.catch(() => {
          startWebAudioFallback();
        });
      }
    } catch {
      startWebAudioFallback();
    }
  };

  const handleRingBell = useCallback(() => {
    playZenBellSound();
    setIsRinging(true);
    // Chọn câu chúc khác câu hiện tại để mỗi lần thỉnh chuông là một điềm lành mới
    setZenBlessing((prev) => {
      const candidates = ZEN_BLESSINGS.filter((b) => b !== prev);
      return candidates[Math.floor(Math.random() * candidates.length)] || ZEN_BLESSINGS[0];
    });

    if (blessingTimerRef.current) clearTimeout(blessingTimerRef.current);
    blessingTimerRef.current = setTimeout(() => {
      setIsRinging(false);
    }, 1800);
  }, [isMuted]);

  useEffect(() => {
    if (audioElementRef.current) {
      audioElementRef.current.muted = isMuted;
    }
    if (audioCtxRef.current) {
      if (isMuted && audioCtxRef.current.state === "running") {
        audioCtxRef.current.suspend().catch(() => {});
      } else if (!isMuted && audioCtxRef.current.state === "suspended") {
        audioCtxRef.current.resume().catch(() => {});
      }
    }
  }, [isMuted]);

  // Hoàn tất và chuyển vào trang trong
  const handleCompleteLogin = useCallback(() => {
    if (hasCompletedRef.current) return;
    const user = authenticatedUser;
    if (!user) {
      setAuthState("error");
      setErrorMessage("Phiên đăng nhập chưa được máy chủ xác thực. Vui lòng đăng nhập lại.");
      return;
    }
    hasCompletedRef.current = true;

    if (audioElementRef.current) {
      audioElementRef.current.pause();
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
    }

    onSuccess(user.name, user.email);
  }, [authenticatedUser, onSuccess]);

  // HÀNH ĐỘNG THẮP NHANG: BÙNG NỔ TIA LỬA + CHUÔNG THIỀN + BẮT ĐẦU TỎA KHÓI
  const handleLightIncense = useCallback(() => {
    if (!isSuccess || !canLightIncense || isIncenseLit) return;
    setIsIncenseLit(true);
    playZenBellSound();

    // Sinh chùm tia lửa mồi rực rỡ khi chạm
    const canvas = canvasRef.current;
    if (canvas) {
      const imgNativeW = 1376;
      const imgNativeH = 768;
      const scale = Math.max(canvas.width / imgNativeW, canvas.height / imgNativeH);
      const imgOffsetX = (canvas.width - imgNativeW * scale) / 2;
      const imgOffsetY = (canvas.height - imgNativeH * scale) / 2;
      const censerMouthX = imgOffsetX + 837 * scale;
      const censerMouthY = imgOffsetY + 673 * scale;
      const tipY = censerMouthY - 120 * scale;

      const burstSparks: SparkParticle[] = [];
      for (let i = 0; i < 28; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = (0.8 + Math.random() * 2.2) * scale;
        burstSparks.push({
          x: censerMouthX + (Math.random() - 0.5) * 16 * scale,
          y: tipY + (Math.random() - 0.5) * 4 * scale,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.2 * scale,
          size: (0.9 + Math.random() * 1.2) * scale,
          life: 0,
          maxLife: 28 + Math.random() * 22,
        });
      }
      sparksRef.current = burstSparks;
    }
  }, [isSuccess, canLightIncense, isIncenseLit, isMuted]);

  // Sau khi người dùng đã tự tay thắp nhang, cho 5.5s chiêm nghiệm rồi tự chuyển trang
  useEffect(() => {
    if (!isSuccess || !isIncenseLit) return;

    const redirectTimer = window.setTimeout(() => {
      handleCompleteLogin();
    }, 5500);

    return () => window.clearTimeout(redirectTimer);
  }, [
    isSuccess,
    isIncenseLit,
    handleCompleteLogin,
  ]);

        // =========================================================================
  // BỨC TRANH SỐNG THIỀN VỊ THUẦN VIỆT (ORGANIC CINEMATIC LIVING CANVAS):
  // Hiệu ứng vật lý tự nhiên, thanh thoát, chân thực 100%:
  // 1. Từng cuộn khói trầm mỏng manh, mềm mại như lụa bốc lên từ lòng Lư Hương
  // 2. Bụi nắng mai li ti (Atmospheric Sunlit Motes) lấp lánh như nắng rọi qua cửa chùa
  // 3. Vài cánh sen thanh khiết khẽ chao nghiêng theo làn gió sớm
  // 4. Hơi ấm bảng lảng bên chén trà sen
  // 5. Mặt hồ sen gợn ánh bình minh lấp lánh tự nhiên
  // =========================================================================
  useEffect(() => {
    const canvas = canvasRef.current;
    const section = leftSectionRef.current;
    if (!canvas || !section) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let animId: number | null = null;
    let disposed = false;
    let width = (canvas.width = section.clientWidth);
    let height = (canvas.height = section.clientHeight);

    // 5 cánh sen rơi thật mỏng, nhẹ và thưa thớt, tự nhiên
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

    // Bụi nắng mai li ti (kích thước siêu nhỏ 0.8 - 1.8px, chân thực như nắng rọi qua kẽ lá)
    const sunlitMotes = Array.from({ length: 42 }, () => ({
      x: Math.random(),
      y: Math.random(),
      size: 0.8 + Math.random() * 1.2,
      speedY: 0.0002 + Math.random() * 0.00035,
      pulseSpeed: 0.0018 + Math.random() * 0.0028,
      seed: Math.random() * 100,
      baseAlpha: 0.25 + Math.random() * 0.45,
    }));

    // Gợn sóng lấp lánh trên mặt nước hồ sen (rất mảnh và tinh tế)
    const waterGlints = Array.from({ length: 12 }, () => ({
      xRel: 0.46 + Math.random() * 0.26,
      yRel: 0.62 + Math.random() * 0.16,
      width: 4 + Math.random() * 8,
      height: 1.0 + Math.random() * 1.0,
      pulseSpeed: 0.0025 + Math.random() * 0.0035,
      seed: Math.random() * 100,
    }));

    // Các cụm khói trầm hữu cơ (không dùng nét vẽ vector cứng)
    const smokePuffs: {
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
    }[] = [];

    // Hơi nước chén trà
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
        section &&
        (canvas.width !== section.clientWidth || canvas.height !== section.clientHeight)
      ) {
        width = canvas.width = section.clientWidth;
        height = canvas.height = section.clientHeight;
      }

      parallaxRef.current.x += (parallaxRef.current.targetX - parallaxRef.current.x) * 0.08;
      parallaxRef.current.y += (parallaxRef.current.targetY - parallaxRef.current.y) * 0.08;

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

      // ==========================================
      // 1. ÁNH NẮNG MAI & VẦNG QUANG CHIẾU QUA MÁI CHÙA (THOANG THOẢNG, ÊM DỊU)
      // ==========================================
      const sunX = imgOffsetX + 850 * scale + imgShiftX;
      const sunY = imgOffsetY + 320 * scale + imgShiftY;
      const sunBreathe = 0.88 + 0.12 * Math.sin(now * 0.0008);

      ctx.save();
      const sunGlow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 260 * scale);
      sunGlow.addColorStop(0, `rgba(255, 245, 215, ${0.18 * sunBreathe})`);
      sunGlow.addColorStop(0.4, `rgba(255, 220, 150, ${0.08 * sunBreathe})`);
      sunGlow.addColorStop(1, "rgba(255, 200, 100, 0)");
      ctx.fillStyle = sunGlow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 260 * scale, 0, Math.PI * 2);
      ctx.fill();

      // Vạt nắng nhẹ quét qua hồ
      const rayAngle = -0.58 + Math.sin(now * 0.0005) * 0.02;
      ctx.beginPath();
      ctx.moveTo(sunX, sunY);
      ctx.lineTo(sunX + Math.cos(rayAngle - 0.2) * 500 * scale, sunY + Math.sin(rayAngle - 0.2) * 500 * scale);
      ctx.lineTo(sunX + Math.cos(rayAngle + 0.2) * 500 * scale, sunY + Math.sin(rayAngle + 0.2) * 500 * scale);
      ctx.closePath();
      const rayGrad = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, 500 * scale);
      rayGrad.addColorStop(0, `rgba(255, 250, 225, ${0.12 * sunBreathe})`);
      rayGrad.addColorStop(0.5, `rgba(255, 230, 160, ${0.04 * sunBreathe})`);
      rayGrad.addColorStop(1, "rgba(255, 230, 160, 0)");
      ctx.fillStyle = rayGrad;
      ctx.fill();
      ctx.restore();

      // ==========================================
      // 2. GỢN SÁNG LĂN TĂN TRÊN MẶT HỒ SEN (TỰ NHIÊN, KHÔNG GIẢ TẠO)
      // ==========================================
      ctx.save();
      waterGlints.forEach((glint) => {
        const gx = imgOffsetX + glint.xRel * imgNativeW * scale + imgShiftX * 0.5;
        const gy = imgOffsetY + glint.yRel * imgNativeH * scale + imgShiftY * 0.5;
        if (gx < -20 || gx > width + 20 || gy < -20 || gy > height + 20) return;

        const pulse = 0.5 + 0.5 * Math.sin(now * glint.pulseSpeed + glint.seed);
        if (pulse < 0.35) return;

        const glintAlpha = (pulse - 0.35) * 0.45;
        ctx.beginPath();
        ctx.ellipse(gx, gy, glint.width * scale * pulse, glint.height * scale, 0, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255, 255, 240, ${glintAlpha})`;
        ctx.shadowColor = "#fef08a";
        ctx.shadowBlur = 3 * scale;
        ctx.fill();
      });
      ctx.restore();

      // ==========================================
      // 3. KHÓI TRẦM HƯƠNG HỮU CƠ (ORGANIC VOLUMETRIC SMOKE)
      // TUYỆT ĐỐI KHÔNG DÙNG ĐƯỜNG KẺ VECTOR CỨNG, MÀ LÀ TỪNG CỤM KHÓI MỜ BẢNG LẢNG
      // ==========================================
      const censerMouthX = imgOffsetX + 368 * scale + imgShiftX;
      const censerMouthY = imgOffsetY + 468 * scale + imgShiftY;

      // Sinh cụm khói mờ mới theo nhịp thở của trầm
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
      // Hòa trộn mềm mại với ảnh nền (không đè bẹp ảnh gốc)
      for (let i = smokePuffs.length - 1; i >= 0; i--) {
        const p = smokePuffs[i];
        p.age++;

        if (p.age >= p.maxAge) {
          smokePuffs.splice(i, 1);
          continue;
        }

        const prog = p.age / p.maxAge;
        const naturalSway = Math.sin(now * p.swayFreq + p.seed + p.y * 0.008) * p.swayAmp * (1 + prog * 1.5) * scale;

        p.x += p.vx + naturalSway;
        p.y += p.vy;
        p.radius = 3.0 * scale + (p.maxRadius - 3.0 * scale) * Math.pow(prog, 0.65);

        // Đường cong mờ dần tự nhiên theo thời gian
        if (prog < 0.2) {
          p.alpha = (prog / 0.2) * p.maxAlpha;
        } else {
          p.alpha = Math.max(0, (1 - (prog - 0.2) / 0.8) * p.maxAlpha);
        }

        const smokeGrad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.radius);
        smokeGrad.addColorStop(0, `rgba(248, 246, 242, ${p.alpha})`);
        smokeGrad.addColorStop(0.45, `rgba(240, 236, 230, ${p.alpha * 0.55})`);
        smokeGrad.addColorStop(0.85, `rgba(235, 230, 222, ${p.alpha * 0.15})`);
        smokeGrad.addColorStop(1, "rgba(230, 225, 218, 0)");

        ctx.fillStyle = smokeGrad;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // ==========================================
      // 4. HƠI NƯỚC ẤM BÊN CHÉN TRÀ SEN (MỎNG MANH, DỊU DÀNG)
      // ==========================================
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

        const steamGrad = ctx.createRadialGradient(tp.x, tp.y, 0, tp.x, tp.y, tp.radius * (1 + prog * 2.0));
        steamGrad.addColorStop(0, `rgba(255, 255, 255, ${tp.alpha})`);
        steamGrad.addColorStop(1, "rgba(255, 255, 255, 0)");

        ctx.fillStyle = steamGrad;
        ctx.beginPath();
        ctx.arc(tp.x, tp.y, tp.radius * (1 + prog * 2.0), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // ==========================================
      // 5. CÁNH SEN RƠI THANH THOÁT (TỰ NHIÊN, KHÔNG LỐ BỊCH)
      // ==========================================
      ctx.save();
      lotusPetals.forEach((petal) => {
        petal.y += petal.speedY;
        petal.x += petal.speedX + Math.sin(now * 0.0014 + petal.swaySeed) * 0.00025;
        petal.rotation += petal.rotSpeed;

        if (petal.y > 1.05) {
          petal.y = -0.05;
          petal.x = Math.random() * 0.85;
        }
        if (petal.x > 1.05) petal.x = -0.05;

        const drawX = petal.x * width + imgShiftX * 0.6;
        const drawY = petal.y * height + imgShiftY * 0.6;

        if (drawX < -20 || drawX > width + 20 || drawY < -20 || drawY > height + 20) return;

        ctx.save();
        ctx.translate(drawX, drawY);
        ctx.rotate(petal.rotation);

        ctx.beginPath();
        ctx.moveTo(0, -petal.size * scale);
        ctx.bezierCurveTo(petal.size * 0.5 * scale, -petal.size * 0.3 * scale, petal.size * 0.55 * scale, petal.size * 0.5 * scale, 0, petal.size * scale);
        ctx.bezierCurveTo(-petal.size * 0.55 * scale, petal.size * 0.5 * scale, -petal.size * 0.5 * scale, -petal.size * 0.3 * scale, 0, -petal.size * scale);

        const petalGrad = ctx.createLinearGradient(0, -petal.size * scale, 0, petal.size * scale);
        petalGrad.addColorStop(0, "rgba(255, 200, 210, 0.55)");
        petalGrad.addColorStop(0.6, "rgba(255, 235, 240, 0.45)");
        petalGrad.addColorStop(1, "rgba(255, 255, 255, 0.65)");
        ctx.fillStyle = petalGrad;
        ctx.fill();
        ctx.restore();
      });
      ctx.restore();

      // ==========================================
      // 6. BỤI NẮNG MAI LI TI (SUNLIT DUST MOTES - NHỎ, THẬT NHƯ ÁNH SÁNG NGOÀI ĐỜI)
      // ==========================================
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

        if (moteDrawX < -10 || moteDrawX > width + 10 || moteDrawY < -10 || moteDrawY > height + 10) return;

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

      // ==========================================
      // 7. HOA LỬA HOA SEN RỰC RỠ KHI CHẠM / CLICK
      // ==========================================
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

    const stopAnimation = () => {
      if (animId !== null) {
        cancelAnimationFrame(animId);
        animId = null;
      }
    };

    const startAnimation = () => {
      if (disposed || document.hidden || animId !== null) return;
      animId = requestAnimationFrame(render);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopAnimation();
      } else {
        startAnimation();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    startAnimation();

    return () => {
      disposed = true;
      stopAnimation();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [isSuccess, isIncenseLit]);

  // Xử lý submit email
  const [fieldErrors, setFieldErrors] = useState({ email: "", password: "" });

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting || isSuccess) return;

    setErrorMessage("");
    const emailInput = e.currentTarget.elements.namedItem("email") as HTMLInputElement;
    const email = identifier.trim();
    const errors = {
      email: !email ? "Vui lòng nhập email."
        : email.length > 255 || emailInput.validity.typeMismatch || !email.split("@")[1]?.includes(".")
        ? "Nhập email đúng định dạng, ví dụ tenban@example.com." : "",
      password: password ? "" : "Vui lòng nhập mật khẩu.",
    };
    setFieldErrors(errors);
    if (errors.email || errors.password) {
      const field = e.currentTarget.elements.namedItem(errors.email ? "email" : "password");
      if (field instanceof HTMLInputElement) field.focus();
      return;
    }
    setAuthState("submitting");

    const timer = setTimeout(async () => {
      const result = await loginAccount(email, password, rememberEmail);
      if (!result.success) {
        setAuthState("error");
        if (result.errorCode === "EMAIL_NOT_VERIFIED") {
          setEmailVerificationPending(true);
          setShowPassword(false);
          setVerificationNote("Nhập mã đã nhận hoặc yêu cầu gửi mã mới.");
          onImmersiveChange?.(false);
          return;
        }
        const failMsg = result.error || "Tài khoản hoặc mật khẩu không chính xác.";
        setErrorMessage(failMsg);
        onImmersiveChange?.(false);
        return;
      }

      syncRememberedEmail(result.user.email, rememberEmail);
      await onSuccess(result.user.name, result.user.email, result.user.role, result.user.id);
      setAuthState("idle");
    }, 280);

    timeoutRefs.current.push(timer);
  };

  const handleRequestEmailVerification = async () => {
    if (remaining || isSubmitting || resending) return;
    setResending(true);
    setVerificationNote("");
    setErrorMessage("");
    try {
      await requestEmailVerification(identifier);
      startWait();
      setEmailVerificationCode("");
      setVerificationNote("Nếu email thuộc tài khoản chưa xác minh, mã mới sẽ được gửi. Mã cũ không còn hiệu lực.");
    } catch {
      setErrorMessage("Chưa gửi được mã xác minh lúc này. Vui lòng thử lại sau.");
    } finally {
      setResending(false);
    }
  };

  const handleVerifyEmail = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMessage("");
    if (isSubmitting || resending) return;
    setVerificationNote("");
    if (!/^\d{6}$/.test(emailVerificationCode.trim())) {
      setErrorMessage("Vui lòng nhập mã xác minh gồm 6 chữ số.");
      return;
    }
    setAuthState("submitting");
    const result = await verifyRegistrationEmail(identifier, emailVerificationCode, password, rememberEmail);
    if (!result.success) {
      setAuthState("error");
      setErrorMessage(result.error || "Mã xác minh không đúng hoặc đã hết hạn.");
      return;
    }
    setEmailVerificationPending(false);
    syncRememberedEmail(result.user.email, rememberEmail);
    await onSuccess(result.user.name, result.user.email, result.user.role, result.user.id);
    setAuthState("idle");
  };

  return (
    <div
      className={`split-login-viewport relative flex-col lg:flex-row text-ink transition-all duration-700 motion-reduce:transition-none ${
        isSuccess
          ? "login-success-screen min-h-screen fixed inset-0 z-50 bg-stone-950"
          : "h-screen min-h-screen lg:h-dvh lg:min-h-dvh lg:max-h-dvh"
      }`}
    >
      {/* KHÔNG GIAN BÀN THỜ GIA TIÊN & LƯ HƯƠNG (CINEMATIC TUYỆT ĐỐI KHÔNG CHỮ KHI THÀNH CÔNG) */}
      <section
        ref={leftSectionRef}
        aria-label="Không gian thanh tịnh bàn thờ và lư hương"
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className={`split-login-left login-cinematic-left relative flex-col justify-end select-none bg-stone-950 transition-all duration-1000 ease-out motion-reduce:transition-none overflow-hidden ${
          isSuccess
            ? "w-full h-full min-h-screen z-30"
            : "w-full lg:w-[60%] h-48 sm:h-64 lg:h-full shrink-0 min-h-[200px] lg:min-h-0"
        }`}
      >
        {/* Cụm Điều hướng & Nhận diện Thương hiệu Logo Lư Hương Thuần Việt */}
        <div className="absolute top-5 left-5 z-30 flex items-center gap-2.5">
          {onBack && !isSuccess && (
            <button
              type="button"
              onClick={onBack}
              className="split-back-btn shrink-0"
              title="Quay lại trang chủ"
              aria-label="Quay lại trang chủ"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}

          {!isSuccess && (
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-stone-950/50 hover:bg-stone-950/70 backdrop-blur-md border border-amber-400/35 shadow-lg select-none transition-all">
              <img src="/logo.png" alt="Logo Lư Hương" className="w-5 h-5 object-contain shrink-0 drop-shadow-sm" />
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

        {/* Nút bật/tắt tiếng chuông chỉ hiện trong cảnh sau đăng nhập */}
        <div className={`absolute top-4 right-4 z-40 flex items-center gap-2 ${isSuccess ? "" : "hidden"}`}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsMuted(!isMuted);
            }}
            className="p-2.5 rounded-full bg-stone-900/60 hover:bg-stone-900/90 text-stone-200 border border-amber-500/25 backdrop-blur-md shadow-lg transition-all motion-reduce:transition-none cursor-pointer"
            title={isMuted ? "Bật chuông thiền" : "Tắt chuông thiền"}
            aria-label={isMuted ? "Bật chuông thiền" : "Tắt chuông thiền"}
          >
            {isMuted ? (
              <VolumeX className="w-4 h-4 text-stone-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-amber-400 animate-pulse motion-reduce:animate-none" />
            )}
          </button>
        </div>

        {isSuccess && !isIncenseLit && (
          <div className="absolute bottom-6 left-6 z-40">
            <button
              type="button"
              disabled={!canLightIncense}
              onClick={(event) => {
                event.stopPropagation();
                handleLightIncense();
              }}
              className="min-h-11 rounded-full border border-amber-500/30 bg-stone-900/80 px-5 py-3 text-sm font-medium text-amber-100 backdrop-blur-md disabled:cursor-wait disabled:opacity-60"
            >
              {canLightIncense ? "Đốt nhang" : "Chờ một chút…"}
            </button>
          </div>
        )}

        {/* NÚT VÀO NGAY GÓC PHẢI DƯỚI */}
        {isSuccess && (
          <div className="absolute bottom-6 right-6 z-40">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleCompleteLogin();
              }}
              className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-stone-900/60 hover:bg-stone-900/95 text-stone-300 hover:text-amber-200 border border-amber-500/20 backdrop-blur-md text-xs font-sans shadow-lg transition-all motion-reduce:transition-none cursor-pointer"
              title="Vào ngay"
              aria-label="Vào ngay"
            >
              <span>Vào ngay</span>
              <ArrowRight className="w-3.5 h-3.5 text-amber-400" />
            </button>
          </div>
        )}

        {/* Bức tranh Chốn Thiền Tự Thuần Việt với hiệu ứng Parallax 2.5D */}
        <img
          src="/images/login-vietnamese-sanctuary.jpg"
          alt="Chốn Thiền Tự Thuần Việt - Tin Lắm Tâm Linh"
          style={{
            transform: reducedMotion
              ? "scale(1.02)"
              : `scale(1.02) translate3d(${parallax.x * -6}px, ${parallax.y * -4}px, 0)`,
            transition: reducedMotion
              ? "none"
              : "transform 0.18s cubic-bezier(0.2, 0.8, 0.3, 1)",
          }}
          className={`absolute inset-0 w-full h-full object-cover object-[32%_center] pointer-events-none will-change-transform ${
            isSuccess ? "filter brightness(1.05)" : ""
          }`}
        />

        {/* Vầng hào quang nhẹ quanh lư hương khi đã thắp nhang */}
        {isSuccess && isIncenseLit && (
          <div className="absolute left-1/2 top-[69.5%] -translate-x-1/2 -translate-y-1/2 w-[420px] sm:w-[500px] h-[420px] sm:h-[500px] rounded-full bg-gradient-to-t from-amber-500/25 via-orange-400/10 to-transparent blur-3xl animate-pulse duration-1000 motion-reduce:animate-none pointer-events-none" />
        )}

        {/* Canvas vẽ 3 nén nhang và khói trầm — TUYỆT ĐỐI KHÔNG CÓ BẤT KỲ CHỮ NÀO ĐÈ LÊN */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full pointer-events-none z-20"
        />



      </section>

      {/* CỘT PHẢI: FORM ĐĂNG NHẬP GÓC AN YÊN — CARD SANG TRỌNG, ĐẬM CHẤT THIỀN & DÂN GIAN ĐƯƠNG ĐẠI */}
      <section
        aria-label="Biểu mẫu đăng nhập"
        className={`split-login-right relative transition-all duration-700 ease-in-out motion-reduce:transition-none ${
          isSuccess
            ? "opacity-0 translate-x-12 pointer-events-none w-0 h-0 p-0 overflow-hidden flex-none"
            : "w-full lg:w-[40%] shrink-0 flex flex-col justify-start items-center opacity-100 translate-x-0 lg:h-full lg:max-h-full px-3.5 sm:px-6 py-2.5 sm:py-4 overflow-y-auto"
        }`}
      >
        <div className="my-auto w-full max-w-[420px] flex flex-col items-center py-1">
          {/* THẺ BÀI AN YÊN (SANCTUARY CARD) — KHUNG SƠN MÀI / GIẤY DÓ ÉP KIM SANG TRỌNG */}
          <div className="relative z-10 w-full rounded-2.5xl p-5 sm:p-6 bg-white/88 dark:bg-[#181316]/88 backdrop-blur-2xl border border-amber-900/10 dark:border-amber-400/20 shadow-[0_20px_50px_-10px_rgba(45,20,10,0.12),0_0_0_1px_rgba(212,175,55,0.22)] transition-all">
            {/* 4 Góc kim chi hoa văn cổ điển */}
            <div className="absolute top-2 left-2 w-3.5 h-3.5 border-t-2 border-l-2 border-amber-500/40 rounded-tl-sm pointer-events-none" />
            <div className="absolute top-2 right-2 w-3.5 h-3.5 border-t-2 border-r-2 border-amber-500/40 rounded-tr-sm pointer-events-none" />
            <div className="absolute bottom-2 left-2 w-3.5 h-3.5 border-b-2 border-l-2 border-amber-500/40 rounded-bl-sm pointer-events-none" />
            <div className="absolute bottom-2 right-2 w-3.5 h-3.5 border-b-2 border-r-2 border-amber-500/40 rounded-br-sm pointer-events-none" />

            {/* TIÊU ĐỀ TRANG NHÃ KÈM DẤU ẤN TRIỆN SON KHẮC GỖ VÀ NÚT THỈNH CHUÔNG */}
            <div className="split-form-header mb-3 sm:mb-3.5">
              <div className="split-form-title-row flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div 
                    className="w-8.5 h-8.5 rounded-xl bg-gradient-to-br from-[#9e2431] via-[#851924] to-[#5a1017] border border-amber-400/80 ring-2 ring-amber-400/30 shadow-[0_3px_10px_rgba(158,36,49,0.38)] flex items-center justify-center shrink-0 select-none"
                    title="Triện son An"
                  >
                    <span className="font-serif font-black text-amber-100 text-sm tracking-tight leading-none">
                      安
                    </span>
                  </div>
                  <div>
                    <h1 className="font-serif text-[1.45rem] sm:text-[1.65rem] font-bold text-ink tracking-tight leading-tight">
                      {emailVerificationPending ? "Xác minh email" : "Đăng nhập"}
                    </h1>
                  </div>
                </div>

                {/* Nút thỉnh chuông tĩnh tâm tích hợp trang nhã trong Card */}
                <button
                  type="button"
                  onClick={handleRingBell}
                  className={`group relative inline-flex items-center gap-1.5 px-3 py-1 rounded-full border transition-all duration-300 cursor-pointer backdrop-blur-md shrink-0 ${
                    isRinging
                      ? "bg-amber-500/25 border-amber-500/80 text-amber-950 dark:text-amber-100 shadow-[0_0_18px_rgba(245,158,11,0.4)] scale-105"
                      : "bg-amber-500/10 hover:bg-amber-500/20 border-amber-600/30 hover:border-amber-500 text-amber-900 dark:text-amber-200 shadow-2xs hover:scale-[1.02]"
                  }`}
                  title="Thỉnh một tiếng chuông an định tâm hồn"
                  aria-label="Thỉnh chuông tĩnh tâm"
                >
                  {isRinging && (
                    <span className="absolute inset-0 rounded-full border border-amber-400/70 animate-ping pointer-events-none" />
                  )}
                  <Bell className={`w-3.5 h-3.5 text-amber-600 dark:text-amber-400 transition-transform ${isRinging ? "rotate-12 scale-110" : "group-hover:rotate-12"}`} />
                  <span className="font-serif text-[11px] font-semibold tracking-wide">
                    {isRinging ? "Tĩnh tâm…" : "Thỉnh chuông"}
                  </span>
                </button>
              </div>

              {/* DÒNG THỞ ĐỘNG (DYNAMIC BREATHING LINE) — KHÔNG ĐẺ THÊM CHỮ, BIẾN HÓA ÊM ĐỀM */}
              <div className="mt-1.5 min-h-[1.25rem] flex items-center overflow-hidden">
                {zenBlessing ? (
                  <p className="text-xs font-serif italic text-amber-800 dark:text-amber-300 tracking-wide animate-fade-in transition-all">
                    ✦ {zenBlessing} ✦
                  </p>
                ) : (
                  <p className="text-xs text-muted leading-relaxed transition-all">
                    {emailVerificationPending ? identifier : getTimeBasedGreeting()}
                  </p>
                )}
              </div>
            </div>

          {/* THÔNG BÁO TÁC VỤ ĐANG CHỜ (NẾU CÓ) */}
          {pendingSignalMood && (
            <div className="mb-3.5 p-3 rounded-xl bg-accent-soft border border-line text-xs text-ink flex items-start gap-2.5 shadow-xs">
              <span className="w-2 h-2 rounded-full bg-accent mt-1.5 shrink-0" />
              <div>
                <span className="font-semibold text-accent">Đang chờ lưu: </span>
                <span className="font-medium">{pendingSignalMood}</span>
              </div>
            </div>
          )}

          {/* HỘP BÁO LỖI */}
          {errorMessage && (
            <div
              role="alert"
              className="mb-3.5 p-3 rounded-xl bg-danger-soft border border-danger/30 text-xs text-danger flex items-start gap-2 shadow-xs"
            >
              <span className="font-bold leading-none mt-0.5">✕</span>
              <span className="leading-relaxed flex-1">{errorMessage}</span>
            </div>
          )}

          {emailVerificationPending && (
            <form onSubmit={handleVerifyEmail} className="mb-4 space-y-2.5 rounded-xl border border-amber-900/15 bg-amber-50/60 p-3 dark:border-amber-300/20 dark:bg-stone-900/60">
              <label htmlFor="login-email-verification-code" className="block text-xs font-semibold text-ink">Mã xác minh email</label>
              <input
                id="login-email-verification-code" autoFocus
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                disabled={isSubmitting || resending}
                value={emailVerificationCode}
                onPaste={(event) => {
                  const text = event.clipboardData.getData("text").trim();
                  const digits = text.replace(/[\s-]/g, "");
                  if (/^\d{6}$/.test(digits)) {
                    event.preventDefault();
                    setEmailVerificationCode(digits);
                    setErrorMessage("");
                  } else if (!/^\d{1,5}$/.test(text)) {
                    event.preventDefault();
                    setErrorMessage("Hãy dán một mã gồm 6 chữ số.");
                  }
                }}
                onChange={(event) => {
                  setEmailVerificationCode(event.target.value.replace(/\D/g, "").slice(0, 6));
                  setErrorMessage("");
                }}
                placeholder="Nhập mã 6 chữ số"
                className="w-full h-11 px-3 rounded-lg border border-stone-300 bg-white dark:bg-stone-900 dark:border-stone-600 text-center tracking-[0.35em] text-ink focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
              <button type="submit" disabled={isSubmitting || resending || emailVerificationCode.length !== 6} className="w-full rounded-lg bg-[#8f202b] py-2 text-sm font-semibold text-white disabled:opacity-60">
                {isSubmitting ? "Đang xác minh..." : "Xác minh email và đăng nhập"}
              </button>
              <button type="button" onClick={() => void handleRequestEmailVerification()} disabled={isSubmitting || resending || remaining > 0} className="w-full min-h-11 dark:text-amber-300 text-xs font-semibold text-[#8f202b] hover:underline disabled:opacity-60">
                {resending ? "Đang gửi lại…" : remaining ? `Gửi lại sau ${remaining}s` : "Gửi lại mã xác minh"}
              </button>
              {verificationNote && <p role="status" className="text-muted">{verificationNote}</p>}
              <button type="button" className="w-full min-h-11 text-sm text-accent" disabled={isSubmitting || resending}
                onClick={() => {
                  setEmailVerificationPending(false);
                  setEmailVerificationCode("");
                  setVerificationNote("");
                  setPassword("");
                  setErrorMessage("");
                  resetWait();
                  requestAnimationFrame(() => document.getElementById("login-email")?.focus());
                }}>Dùng tài khoản khác</button>
            </form>
          )}



          {/* FORM NHẬP LIỆU GỌN GÀNG, ĐẸP MẮT */}
          <form noValidate hidden={emailVerificationPending} onSubmit={handleSubmit} className="space-y-2.5 sm:space-y-3">
            <div>
              <label
                htmlFor="login-email"
                className="block text-[11px] sm:text-xs font-semibold text-ink mb-1 tracking-wide"
              >
                Email
              </label>
              <div className="relative group">
                <Mail className="w-4 h-4 text-stone-400 group-focus-within:text-amber-600 dark:group-focus-within:text-amber-400 transition-colors absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  autoComplete="username"
                  required
                  disabled={isSubmitting}
                  value={identifier}
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (fieldErrors.email) setFieldErrors(prev => ({ ...prev, email: "" }));
                    setErrorMessage("");
                  }}
                  placeholder="tenban@domain.com"
                  className="w-full h-11 pl-9 pr-3 rounded-xl border border-stone-300/80 dark:border-stone-700/80 bg-stone-50/60 dark:bg-stone-900/60 text-sm text-ink placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 dark:focus:border-amber-400 focus:bg-white dark:focus:bg-stone-900 transition-all shadow-2xs disabled:opacity-60"
                />
              </div>
              {fieldErrors.email && (
                <p id="login-email-error" role="alert" className="mt-1 text-sm text-danger">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label
                  htmlFor="login-password"
                  className="text-[11px] sm:text-xs font-semibold text-ink tracking-wide"
                >
                  Mật khẩu
                </label>
                {onGoToForgotPassword && (
                  <button
                    type="button"
                    onClick={onGoToForgotPassword}
                    disabled={isSubmitting}
                    className="text-[13px] text-accent dark:text-amber-400 hover:text-amber-800 dark:hover:text-amber-300 hover:underline cursor-pointer disabled:opacity-50 font-medium"
                  >
                    Quên mật khẩu?
                  </button>
                )}
              </div>
              <div className="relative group">
                <Lock className="w-4 h-4 text-stone-400 group-focus-within:text-amber-600 dark:group-focus-within:text-amber-400 transition-colors absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  disabled={isSubmitting}
                  value={password}
                  aria-invalid={Boolean(fieldErrors.password)}
                  aria-describedby={fieldErrors.password ? "login-password-error" : undefined}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors(prev => ({ ...prev, password: "" }));
                    setErrorMessage("");
                  }}
                  placeholder="••••••••••••"
                  className="w-full h-11 pl-9 pr-12 rounded-xl border border-stone-300/80 dark:border-stone-700/80 bg-stone-50/60 dark:bg-stone-900/60 text-sm text-ink placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-500/20 focus:border-amber-600 dark:focus:border-amber-400 focus:bg-white dark:focus:bg-stone-900 transition-all shadow-2xs disabled:opacity-60"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  disabled={isSubmitting}
                  className="absolute right-0 top-1/2 -translate-y-1/2 grid h-11 w-11 place-items-center rounded-xl text-stone-600 dark:text-stone-300 hover:text-amber-700 dark:hover:text-amber-400 cursor-pointer disabled:opacity-50 transition-colors p-1"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              {fieldErrors.password && (
                <p id="login-password-error" role="alert" className="mt-1 text-sm text-danger">
                  {fieldErrors.password}
                </p>
              )}
            </div>

            {/* Checkbox nhớ tài khoản / duy trì đăng nhập an tâm */}
            <div className="pt-0.5 pb-0.5">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="remember-email"
                  checked={rememberEmail}
                  disabled={isSubmitting}
                  onChange={(e) => setRememberEmail(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-stone-300 text-accent accent-[#8f202b] focus:ring-amber-500/30 cursor-pointer"
                />
                <label
                  htmlFor="remember-email"
                  className="text-xs text-muted cursor-pointer select-none font-medium"
                >
                  Duy trì đăng nhập trên thiết bị này
                </label>
              </div>
              <p className="text-[11px] text-muted/85 mt-1 pl-[22px] leading-snug">
                {rememberEmail
                  ? "Phiên sẽ được giữ lại cho các lần mở trình duyệt tiếp theo."
                  : "Mặc định phiên kết thúc khi bạn đóng hoàn toàn trình duyệt."}
              </p>
            </div>

            {/* Nút bấm Đăng nhập chính sơn mài ánh kim cao cấp */}
            <button
              type="submit"
              disabled={isSubmitting}
              className="group relative w-full h-10.5 sm:h-11 rounded-xl bg-gradient-to-r from-[#8f202b] via-[#a62432] to-[#781721] hover:from-[#7e1923] hover:via-[#95202c] hover:to-[#68131b] border border-amber-300/60 text-[#fffaf0] font-serif text-[14.5px] font-semibold tracking-wide flex items-center justify-center gap-2 transition-all motion-reduce:transition-none shadow-[0_3px_16px_rgba(143,32,43,0.32),0_0_10px_rgba(212,175,55,0.18)] hover:shadow-[0_5px_22px_rgba(143,32,43,0.45),0_0_14px_rgba(212,175,55,0.28)] overflow-hidden cursor-pointer disabled:opacity-60 active:scale-[0.99]"
            >
              {/* Ánh kim lướt nhẹ */}
              <div className="absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 bg-gradient-to-r from-transparent via-white/20 to-transparent pointer-events-none" />

              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-amber-200" />
                  <span>Đang kết nối...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  <span>Đăng nhập</span>
                </>
              )}
            </button>

            {/* Phân cách Hoặc */}
            <div className="relative my-2 text-center">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-amber-900/10 dark:border-amber-400/15" />
              </div>
              <span className="relative bg-white/95 dark:bg-[#181316] px-2.5 font-serif text-[11px] text-muted">
                ✦ Hoặc ✦
              </span>
            </div>

            {/* Nút Đăng nhập bằng Google */}
            <div className="relative w-full min-h-9.5 flex justify-center" aria-label="Đăng nhập bằng Google">
              <div
                ref={googleButtonRef}
                className={`w-full min-w-0 flex justify-center ${googleButtonState === "ready" ? "" : "absolute inset-x-0 invisible"} ${isSubmitting ? "pointer-events-none opacity-60" : ""}`}
                aria-busy={isSubmitting}
              />
              {googleButtonState !== "ready" && (
                <button
                  type="button"
                  onClick={handleGoogleClick}
                  disabled={isSubmitting || googleButtonState === "loading" || googleButtonState === "missing-config"}
                  className="w-full h-10 rounded-xl border border-stone-300 dark:border-stone-700 bg-white hover:bg-stone-50 dark:bg-stone-900 dark:hover:bg-stone-850 text-stone-700 dark:text-stone-200 font-medium text-xs sm:text-sm flex items-center justify-center gap-2 transition-all shadow-2xs hover:shadow-xs hover:border-stone-400 cursor-pointer disabled:opacity-60 active:scale-[0.99]"
                >
                  <svg className="w-4.5 h-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                    />
                  </svg>
                  <span>{googleButtonState === "loading" ? "Đang tải Google…" : googleButtonState === "missing-config" ? "Google chưa khả dụng" : "Tiếp tục với Google"}</span>
                </button>
              )}
            </div>
          </form>

          {/* Chuyển sang Đăng ký */}
          <div className="text-center text-xs text-muted mt-3 pt-2.5 border-t border-amber-900/10 dark:border-amber-400/15">
            <span>Chưa có tài khoản? </span>
            <button
              type="button"
              onClick={onGoToRegister}
              disabled={isSubmitting}
              className="text-[#8f202b] dark:text-[#f18a83] font-semibold hover:underline cursor-pointer ml-1"
            >
              Tạo tài khoản →
            </button>
          </div>
        </div>
        </div>
      </section>
    </div>
  );
};

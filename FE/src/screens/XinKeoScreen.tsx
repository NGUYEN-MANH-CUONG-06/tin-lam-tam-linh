import React, { useEffect, useId, useRef, useState } from "react";
import "../styles/XinKeoScreen.css";
import { KeoReading } from "../components/XamReading";
import { SchoolSupportNotice } from "../components/SchoolSupportNotice";
import { isReadingAiEnabledInBuild } from "../lib/xamReading";
import { getSessionGeneration } from "../lib/api";
import {
  ArrowRight,
  ArrowUp,
  BookOpen,
  Briefcase,
  Check,
  Copy,
  Flower2,
  History,
  Home,
  Info,
  Lightbulb,
  LogIn,
  RotateCcw,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  castXinKeo,
  createXinKeoSession,
  loadXinKeoOutcomeCatalog,
  loadXinKeoSession,
  loadXinKeoSessions,
} from "../data/reflectionService";
import type {
  XinKeoCast,
  XinKeoOutcomeCatalogItem,
  XinKeoSession,
} from "../data/reflectionService";
import {
  KEO_TOPICS,
  formatKeoSessionDate,
  formatKeoShareText,
  getKeoTopicOption,
  getKeoTopicPrompts,
  parseKeoSessionQuestion,
  type KeoTopicId,
} from "../data/xinKeoScreenData";
import { orderedKeo } from "../lib/keoHistory";

interface XinKeoScreenProps {
  onBackToExperience: () => void;
  onGoToCulture?: () => void;
  onGoToHome?: () => void;
  onGoToLogin?: () => void;
  onGoToMembership?: () => void;
  drawId?: string | null;
  isLoggedIn?: boolean;
}

type KeoOutcome = XinKeoCast & { badgeColor: string };

const KEO_BADGE_COLORS: Record<XinKeoCast["type"], string> = {
  "nhat-am-nhat-duong": "bg-success-soft text-success border border-success/30",
  "nhi-duong": "bg-gold-soft text-gold border border-gold/40",
  "nhi-am": "bg-surface-soft text-muted border border-line",
};

const KEO_TOPIC_ICONS: Record<KeoTopicId, React.FC<{ className?: string }>> = {
  hoctap: BookOpen,
  congviec: Briefcase,
  giadinh: Home,
  binhan: Flower2,
};

const toKeoOutcome = (cast: XinKeoCast): KeoOutcome => ({
  ...cast,
  subTitle: cast.subTitle || "",
  badgeColor: KEO_BADGE_COLORS[cast.type],
});

// SVG Crescent Moon Divination Piece
// Keo âm dương — hình lưỡi liềm gỗ hương đỏ cổ truyền
// Hình dạng: crescent nằm ngang, dày ở giữa, 2 đầu bo tròn
// Mặt Dương (Úp)  = lưng cong vòm bóng loáng (thấy mặt cong)
// Mặt Âm  (Ngửa) = mặt phẳng xẻ gỗ, thớ gỗ nổi rõ
const CrescentKeoPiece: React.FC<{
  side: "am" | "duong";
  mirror?: boolean;
  rotationClass: string;
  isCasting: boolean;
  hasCast: boolean;
  animClass?: string;
  shadowClass?: string;
  settledClass?: string;
  settledShadowClass?: string;
  onSettle?: () => void;
}> = ({
  side,
  mirror = false,
  rotationClass,
  isCasting,
  hasCast,
  animClass = "",
  shadowClass = "",
  settledClass = "",
  settledShadowClass = "",
  onSettle,
}) => {
  // Keo thật là nửa bầu dục dựng đứng: mép ngoài tròn, mép trong cắt cong.
  const uid = useId().replace(/:/g, "");
  const gradDuongId = `rw_duong_${uid}`;
  const gradAmId = `rw_am_${uid}`;
  const domeHlId = `dome_hl_${uid}`;
  const glossId = `gloss_${uid}`;
  const grainId = `grain_${uid}`;
  const kshadowId = `kshadow_${uid}`;
  const outerPath = "M 96,10 C 140,18 164,52 162,94 C 160,137 133,166 98,172";
  const innerReturn =
    "C 86,174 77,166 80,151 C 89,115 88,64 78,28 C 75,15 83,7 96,10 Z";
  const fullPath = outerPath + " " + innerReturn;

  return (
    <div className="flex flex-col items-center">
      <div
        className={`relative w-24 min-[390px]:w-28 sm:w-36 h-20 min-[390px]:h-24 sm:h-30 select-none ${
          isCasting
            ? animClass
            : hasCast
              ? `transition-none ${settledClass}`
              : `transition-transform duration-700 ${rotationClass}`
        }`}
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget && isCasting) onSettle?.();
        }}
      >
        <svg viewBox="0 0 180 180" className="w-full h-full overflow-visible">
          <defs>
            {/* ── Base rosewood gradient ─────────────── */}
            <linearGradient id={gradDuongId} x1="30%" y1="0%" x2="70%" y2="100%">
              <stop offset="0%" stopColor="#d8835e" />
              <stop offset="30%" stopColor="#a9472d" />
              <stop offset="70%" stopColor="#6e2419" />
              <stop offset="100%" stopColor="#3b120d" />
            </linearGradient>

            <linearGradient id={gradAmId} x1="20%" y1="0%" x2="80%" y2="100%">
              <stop offset="0%" stopColor="#f0ba82" />
              <stop offset="45%" stopColor="#d98d60" />
              <stop offset="80%" stopColor="#b96340" />
              <stop offset="100%" stopColor="#854027" />
            </linearGradient>

            {/* ── Convex dome highlight (Dương) ──────── */}
            <radialGradient
              id={domeHlId}
              cx="50%"
              cy="30%"
              r="60%"
              fx="48%"
              fy="18%"
            >
              <stop offset="0%" stopColor="#ffd2ab" stopOpacity="0.9" />
              <stop offset="30%" stopColor="#e18a64" stopOpacity="0.55" />
              <stop offset="70%" stopColor="#8b3020" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#3b120d" stopOpacity="0" />
            </radialGradient>

            {/* Gloss lacquer overlay (Dương) */}
            <radialGradient id={glossId} cx="50%" cy="22%" r="55%">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.32" />
              <stop offset="45%" stopColor="#ff9aaa" stopOpacity="0.12" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
            </radialGradient>

            {/* ── Wood grain pattern (Âm face) ───────── */}
            <pattern
              id={grainId}
              width="28"
              height="28"
              patternUnits="userSpaceOnUse"
              patternTransform="rotate(-30) scale(1)"
            >
              <line
                x1="0"
                y1="2"
                x2="28"
                y2="2"
                stroke="#9c5436"
                strokeWidth="0.7"
                strokeOpacity="0.5"
              />
              <line
                x1="0"
                y1="7"
                x2="28"
                y2="7"
                stroke="#6e321e"
                strokeWidth="1.1"
                strokeOpacity="0.52"
              />
              <line
                x1="0"
                y1="13"
                x2="28"
                y2="13"
                stroke="#bd7048"
                strokeWidth="0.5"
                strokeOpacity="0.5"
              />
              <line
                x1="0"
                y1="19"
                x2="28"
                y2="19"
                stroke="#7e3e26"
                strokeWidth="1.3"
                strokeOpacity="0.48"
              />
              <line
                x1="0"
                y1="25"
                x2="28"
                y2="25"
                stroke="#e8a572"
                strokeWidth="0.5"
                strokeOpacity="0.4"
              />
            </pattern>

            {/* ── Drop shadow filter ──────────────────── */}
            <filter id={kshadowId} x="-12%" y="-20%" width="124%" height="150%">
              <feDropShadow
                dx="0"
                dy="7"
                stdDeviation="5"
                floodColor="#000"
                floodOpacity="0.7"
              />
            </filter>
          </defs>

          <g
            transform={mirror ? "translate(180 0) scale(-1 1)" : undefined}
            className={side === "duong" ? "" : "hidden"}
          >
            {/* Mặt úp (dương): lưng gỗ cong, phủ sơn bóng. */}
            <g filter={`url(#${kshadowId})`}>
              {/* Phần thành/rìa dày tối ở mép dưới (hiệu ứng 3D chiều dày) */}
              <path
                d="M 98,172 C 133,166 160,137 162,94 L 168,100
                   C 166,143 139,174 102,180 Z"
                fill="#1e0306"
                opacity="0.85"
              />
              {/* Thân chính — mặt lưng cong */}
              <path
                d={fullPath}
                fill={`url(#${gradDuongId})`}
                stroke="#1e0306"
                strokeWidth="1.5"
              />
              {/* Radial dome highlight — tạo cảm giác vòm tròn 3D */}
              <path d={fullPath} fill={`url(#${domeHlId})`} />
              {/* Gloss lacquer */}
              <path d={fullPath} fill={`url(#${glossId})`} />
              {/* Đường gân sáng dọc theo sống lưng vòm */}
              <path
                d="M 101,20 C 134,28 151,57 150,92"
                fill="none"
                stroke="#ef8090"
                strokeWidth="1.6"
                strokeOpacity="0.45"
                strokeLinecap="round"
              />
            </g>
          </g>
          <g
            transform={mirror ? "translate(180 0) scale(-1 1)" : undefined}
            className={side === "am" ? "" : "hidden"}
          >
            {/* Mặt ngửa (âm): mặt gỗ phẳng với thớ gỗ rõ nét. */}
            <g filter={`url(#${kshadowId})`}>
              {/* Viền rìa/thành mỏng tối bên dưới (cho thấy chiều dày gỗ) */}
              <path
                d="M 98,172 C 133,166 160,137 162,94 L 168,100
                   C 166,143 139,174 102,180 Z"
                fill="#280408"
                opacity="0.9"
              />
              {/* Mặt phẳng chính */}
              <path
                d={fullPath}
                fill={`url(#${gradAmId})`}
                stroke="#280408"
                strokeWidth="1.5"
              />
              {/* Thớ gỗ nổi rõ trên mặt phẳng */}
              <path d={fullPath} fill={`url(#${grainId})`} opacity="0.95" />
              {/* Vòng tuổi gỗ tự nhiên (annual rings) trên mặt xẻ */}
              <path
                d="M 96,38 Q 126,63 151,100"
                fill="none"
                stroke="#2e0508"
                strokeWidth="1.0"
                strokeOpacity="0.42"
              />
              <path
                d="M 94,72 Q 120,96 145,132"
                fill="none"
                stroke="#2e0508"
                strokeWidth="0.8"
                strokeOpacity="0.32"
              />
              {/* Vát mép bên trong (chamfer) */}
              <path
                d="M 96,14 C 136,22 159,54 157,94
                   C 155,132 131,160 100,168 C 90,168 84,162 87,151
                   C 96,113 95,64 83,27 C 81,19 87,12 96,14 Z"
                fill="none"
                stroke="#e08090"
                strokeWidth="0.8"
                strokeOpacity="0.35"
              />
              {/* Ánh sáng khuếch tán nhẹ (mặt phẳng phản chiếu ánh sáng đều) */}
              <ellipse
                cx="126"
                cy="84"
                rx="14"
                ry="49"
                fill="#ffffff"
                opacity="0.07"
                transform="rotate(-28 126 84)"
              />
            </g>
          </g>
        </svg>
      </div>

      {/* Ground shadow - nhỏ gọn, mềm mại trong mâm đĩa */}
      <div
        className={`w-20 sm:w-28 h-2 rounded-full bg-black/40 blur-[3px] -mt-1.5 ${
          isCasting
            ? shadowClass
            : hasCast
              ? `transition-none ${settledShadowClass}`
              : "opacity-60 scale-100 transition-all"
        }`}
      />

      {/* Badge nhận diện */}
      <div className="text-center mt-2.5 min-h-[28px] flex items-center justify-center">
        {isCasting ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[11px] font-semibold animate-pulse">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
            <span>Đang gieo quẻ...</span>
          </span>
        ) : hasCast ? (
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11px] font-semibold transition-colors ${
              side === "am"
                ? "bg-amber-500/10 text-amber-800 dark:text-amber-200 border-amber-500/30"
                : "bg-rose-500/10 text-rose-800 dark:text-rose-200 border-rose-500/30"
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                side === "am"
                  ? "bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.8)]"
                  : "bg-rose-400 shadow-[0_0_6px_rgba(251,113,133,0.8)]"
              }`}
            />
            <span>
              {side === "am"
                ? "Mặt phẳng (Âm • Ngửa)"
                : "Mặt cong (Dương • Úp)"}
            </span>
          </span>
        ) : null}
      </div>
    </div>
  );
};

let sharedKeoAudioCtx: AudioContext | null = null;

// Web Audio API: Giả lập âm thanh hai mảnh gỗ gieo lách cách chân thực
const playKeoClackSounds = () => {
  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) return;
    if (!sharedKeoAudioCtx || sharedKeoAudioCtx.state === "closed") {
      sharedKeoAudioCtx = new AudioContextClass();
    }
    const ctx = sharedKeoAudioCtx;
    if (ctx.state === "suspended") {
      void ctx.resume().catch(() => {});
    }

    const activeOscs: OscillatorNode[] = [];
    const playWoodTick = (
      time: number,
      freq: number,
      decay: number,
      vol = 0.35,
    ) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, time);
      osc.frequency.exponentialRampToValueAtTime(
        freq * 0.45,
        time + decay * 0.7,
      );
      gain.gain.setValueAtTime(vol, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + decay);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(time);
      osc.stop(time + decay);
      activeOscs.push(osc);
    };

    const now = ctx.currentTime;
    // Nhịp 1: Chạm đĩa lần đầu (t ~ 1.82s trên chu kỳ 2.6s)
    playWoodTick(now + 1.82, 780, 0.1, 0.45);
    playWoodTick(now + 1.88, 620, 0.12, 0.38);

    // Nhịp 2: Nảy nhẹ lần hai (t ~ 2.15s)
    playWoodTick(now + 2.15, 840, 0.08, 0.25);
    playWoodTick(now + 2.2, 690, 0.09, 0.2);

    // Nhịp 3: Trượt yên vị êm ái (t ~ 2.40s)
    playWoodTick(now + 2.4, 920, 0.05, 0.12);
    return () => {
      activeOscs.forEach((osc) => {
        try { osc.stop(); } catch {}
      });
    };
  } catch {
    // Không làm gián đoạn trải nghiệm nếu trình duyệt chặn tự phát âm thanh
  }
};

export const XinKeoScreen: React.FC<XinKeoScreenProps> = ({
  onBackToExperience,
  onGoToCulture,
  onGoToLogin,
  onGoToMembership,
  drawId,
  isLoggedIn = false,
}) => {
  const [selectedTopic, setSelectedTopic] = useState<KeoTopicId>("binhan");
  const selectedTopicOption = getKeoTopicOption(selectedTopic);
  const selectedTopicLabel = selectedTopicOption.label;
  const topicPrompts = getKeoTopicPrompts(selectedTopic);
  const requiresLogin = !isLoggedIn;
  const [reflectionText, setReflectionText] = useState("");
  const [showPromptSuggestions, setShowPromptSuggestions] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">(
    "idle",
  );
  const copyTimerRef = useRef<number | null>(null);
  const [outcomeCatalog, setOutcomeCatalog] = useState<
    XinKeoOutcomeCatalogItem[]
  >([]);
  const [catalogError, setCatalogError] = useState("");
  const [isCasting, setIsCasting] = useState(false);
  const [castResult, setCastResult] = useState<KeoOutcome | null>(null);
  const [castHistory, setCastHistory] = useState<KeoOutcome[]>([]);
  // Chốt quẻ trước khi tung. Nhờ vậy mặt nhìn thấy trong lúc xoay chính là
  // mặt sẽ chạm đĩa, không bị thay hình ở khoảnh khắc animation kết thúc.
  const [landingResult, setLandingResult] = useState<KeoOutcome | null>(null);
  const motionRef = useRef<{
    cancel: () => void;
    settle: (side: string) => void;
  } | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [throwCount, setThrowCount] = useState(0);
  const [requestError, setRequestError] = useState("");
  const requestLockRef = useRef(false);
  const [isRequestingKeo, setIsRequestingKeo] = useState(false);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [sessionReady, setSessionReady] = useState(!isLoggedIn);
  const [sessionReload, setSessionReload] = useState(0);
  const sessionVersionRef = useRef(0);
  const keoAttemptRef = useRef<{
    sessionId: string;
    requestId: string;
  } | null>(null);
  const [recentSessions, setRecentSessions] = useState<XinKeoSession[]>([]);
  const [recentLoading, setRecentLoading] = useState(false);

  const isSessionLocked =
    isCasting ||
    isRequestingKeo ||
    sessionLoading ||
    Boolean(sessionId) ||
    throwCount > 0;

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    void loadXinKeoOutcomeCatalog()
      .then((items) => {
        if (active) setOutcomeCatalog(items);
      })
      .catch(() => {
        if (active)
          setCatalogError("Chưa tải được nội dung các thế keo từ máy chủ.");
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isLoggedIn) {
      setRecentSessions([]);
      setRecentLoading(false);
      return;
    }
    let active = true;
    setRecentLoading(true);
    void loadXinKeoSessions()
      .then((items) => {
        if (active) setRecentSessions(items);
      })
      .catch(() => {
        // Không chặn luồng gieo keo nếu tải lịch sử gặp lỗi tạm thời.
      })
      .finally(() => {
        if (active) setRecentLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isLoggedIn, drawId, castHistory.length, sessionId]);

  useEffect(() => {
    const version = ++sessionVersionRef.current;

    requestLockRef.current = false;

    setSessionId(null);
    setCastHistory([]);
    setThrowCount(0);
    setCastResult(null);
    setLandingResult(null);
    setIsCasting(false);
    setIsRequestingKeo(false);
    setRequestError("");

    const savedSessionId = new URLSearchParams(window.location.search).get(
      "keoSessionId",
    );

    const canRestoreSession = isLoggedIn;
    setSessionLoading(Boolean(canRestoreSession && savedSessionId));
    setSessionReady(!canRestoreSession || !savedSessionId);

    if (canRestoreSession && savedSessionId) {
      void loadXinKeoSession(savedSessionId)
        .then((session) => {
          if (version !== sessionVersionRef.current) return;

          if ((session.drawId || null) !== (drawId || null)) {
            throw new Error(
              "Phiên xin keo không khớp với lượt xin xăm đang mở.",
            );
          }

          const pendingAttempt = keoAttemptRef.current;

          if (
            pendingAttempt?.sessionId === session.id &&
            session.throws.some((item) => item.id === pendingAttempt.requestId)
          ) {
            // BE đã xác nhận lượt đang chờ: lần bấm sau là lượt mới.
            keoAttemptRef.current = null;
          }

          setSessionId(session.id);
          setThrowCount(session.throws.length);

          const parsedQuestion = parseKeoSessionQuestion(session.question);
          setSelectedTopic(parsedQuestion.topicId);
          setReflectionText(parsedQuestion.wish);

          const previous = orderedKeo(session.throws).map(toKeoOutcome);
          setCastHistory(previous);
          const last = previous.at(-1);

          if (last) {
            const restored = toKeoOutcome(last);
            setLandingResult(restored);
            setCastResult(restored);
          }

          setSessionReady(true);
        })
        .catch(() => {
          if (version !== sessionVersionRef.current) return;

          setSessionReady(false);
          setRequestError(
            "Chưa khôi phục được phiên. Hãy kiểm tra kết nối và tài khoản rồi tải lại phiên.",
          );
        })
        .finally(() => {
          if (version === sessionVersionRef.current) {
            setSessionLoading(false);
          }
        });
    }

    return () => {
      sessionVersionRef.current += 1;
      motionRef.current?.cancel();
      motionRef.current = null;
    };
  }, [drawId, isLoggedIn, sessionReload]);

  const matchingRecentSessions = recentSessions
    .filter(
      (item) =>
        (item.drawId || null) === (drawId || null) &&
        Array.isArray(item.throws) &&
        item.throws.length > 0,
    )
    .slice(0, 6);

  const handleNewSession = () => {
    if (requestLockRef.current || sessionLoading) return;

    keoAttemptRef.current = null;
    setReflectionText("");
    setSelectedTopic("binhan");
    setShowPromptSuggestions(false);

    const url = new URL(window.location.href);
    url.searchParams.delete("keoSessionId");

    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );

    setSessionReload((value) => value + 1);
  };

  const handleSelectRecentSession = (targetSessionId: string) => {
    if (
      requestLockRef.current ||
      isCasting ||
      isRequestingKeo ||
      sessionLoading
    ) {
      return;
    }

    if (targetSessionId === sessionId) {
      const resultEl = document.getElementById("keo-result");
      if (resultEl) {
        resultEl.scrollIntoView({
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
            .matches
            ? "instant"
            : "smooth",
          block: "start",
        });
      }
      return;
    }

    keoAttemptRef.current = null;
    setShowPromptSuggestions(false);

    const url = new URL(window.location.href);
    url.searchParams.set("keoSessionId", targetSessionId);

    window.history.replaceState(
      window.history.state,
      "",
      `${url.pathname}${url.search}${url.hash}`,
    );

    setSessionReload((value) => value + 1);
  };

  const handleCopyResult = async () => {
    if (!castResult) return;
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    const text = formatKeoShareText({
      topicLabel: selectedTopicLabel,
      wish: reflectionText,
      cast: castResult,
    });
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(text);
      setCopyStatus("copied");
    } catch {
      setCopyStatus("error");
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyStatus("idle");
      copyTimerRef.current = null;
    }, 2400);
  };

  const handleCastKeo = async () => {
    if (requestLockRef.current || sessionLoading || !sessionReady) {
      return;
    }

    if (drawId && !isLoggedIn) {
      setRequestError(
        "Hãy đăng nhập để sử dụng phiên liên kết với lượt xin xăm.",
      );
      return;
    }

    if (!isLoggedIn) {
      setRequestError(
        "Vui lòng đăng nhập để gieo và lưu kết quả trên máy chủ.",
      );
      return;
    }

    if (throwCount >= 3) {
      setRequestError(
        "Phiên đã đủ ba lượt. Bạn có thể bắt đầu phiên mới nếu muốn.",
      );
      return;
    }

    const version = sessionVersionRef.current;
    let animationStarted = false;

    requestLockRef.current = true;
    setIsRequestingKeo(true);
    setRequestError("");

    let nextSessionId = sessionId;
    let outcome: KeoOutcome;
    let nextHistory: KeoOutcome[];

    try {
      if (isLoggedIn) {
        if (!nextSessionId) {
          const wish = reflectionText.trim();
          const sessionQuestion = [
            `Chủ đề: ${selectedTopicLabel}`,
            wish ? `Mong muốn: ${wish}` : "",
          ]
            .filter(Boolean)
            .join("\n");

          const session = await createXinKeoSession(
            sessionQuestion,
            drawId || undefined,
          );

          if (version !== sessionVersionRef.current) return;

          nextSessionId = session.id;
          setSessionId(session.id);

          const url = new URL(window.location.href);
          url.searchParams.set("keoSessionId", session.id);

          window.history.replaceState(
            window.history.state,
            "",
            `${url.pathname}${url.search}${url.hash}`,
          );
        }

        // Lấy số lượt thật trước khi gieo tiếp.
        const current = await loadXinKeoSession(nextSessionId);

        if (version !== sessionVersionRef.current) return;

        if ((current.drawId || null) !== (drawId || null)) {
          throw new Error("Phiên không khớp lượt xin xăm.");
        }

        const pendingAttempt = keoAttemptRef.current;

        if (
          pendingAttempt?.sessionId === current.id &&
          current.throws.some((item) => item.id === pendingAttempt.requestId)
        ) {
          keoAttemptRef.current = null;
        }

        setThrowCount(current.throws.length);

        if (current.throws.length >= 3) {
          setRequestError(
            "Phiên đã đủ ba lượt. Hãy xem lại kết quả hoặc chủ động bắt đầu phiên mới.",
          );

          setSessionReload((value) => value + 1);
          return;
        }

        let attempt = keoAttemptRef.current;

        if (!attempt || attempt.sessionId !== nextSessionId) {
          attempt = {
            sessionId: nextSessionId,
            requestId: crypto.randomUUID(),
          };

          keoAttemptRef.current = attempt;
        }

        const cast = await castXinKeo(nextSessionId, attempt.requestId);

        // Chỉ bỏ mã sau khi đã nhận được kết quả.
        if (keoAttemptRef.current === attempt) {
          keoAttemptRef.current = null;
        }

        if (version !== sessionVersionRef.current) return;

        setThrowCount(cast.throwNumber);
        nextHistory = orderedKeo([...current.throws, cast]).map(toKeoOutcome);

        outcome = toKeoOutcome(cast);
      } else {
        throw new Error("Xin keo must be cast by the backend.");
      }

      if (version !== sessionVersionRef.current) return;

      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
      const finish = () => {
        if (version !== sessionVersionRef.current) return;
        setLandingResult(outcome);
        setCastResult(outcome);
        setCastHistory(nextHistory);
        setIsCasting(false);
        requestLockRef.current = false;
      };
      if (reduced.matches) {
        finish();
        return;
      }

      setCastResult(null);
      setLandingResult(null);
      setIsCasting(true);
      const settled = new Set<string>();
      const stopSound = soundOn ? playKeoClackSounds() : undefined;
      const landing = window.setTimeout(() => {
        if (motionRef.current === motion) setLandingResult(outcome);
      }, 1820);
      const fallback = window.setTimeout(complete, 2800);
      function complete() {
        if (motionRef.current !== motion) return;
        motion.cancel();
        motionRef.current = null;
        finish();
      }
      const motion = {
        cancel() {
          window.clearTimeout(landing);
          window.clearTimeout(fallback);
          reduced.removeEventListener("change", complete);
          stopSound?.();
        },
        settle(side: string) {
          settled.add(side);
          if (settled.size === 2) complete();
        },
      };
      motionRef.current = motion;
      animationStarted = true;
      reduced.addEventListener("change", complete);
    } catch {
      if (version !== sessionVersionRef.current) return;

      setRequestError(
        "Chưa xác nhận được lượt gieo. Hãy tải lại phiên để kiểm tra kết quả trước khi gieo tiếp.",
      );

      if (isLoggedIn && nextSessionId) {
        setSessionReady(false);
      }
    } finally {
      if (version === sessionVersionRef.current) {
        setIsRequestingKeo(false);
        if (!animationStarted) {
          requestLockRef.current = false;
        }
      }
    }
  };

  return (
    <div className="screen-shell">
      <main className="page-container max-w-6xl py-5 sm:py-6 space-y-5">
        {/* Top Breadcrumb & Session Status */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted">
          <nav aria-label="Đường dẫn" className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToExperience}
              className="hover:text-accent cursor-pointer transition-colors"
            >
              Trải nghiệm
            </button>
            <span aria-hidden="true">/</span>
            <span className="text-accent font-semibold">Xin keo âm dương</span>
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface border border-line text-xs font-medium text-ink">
              <span className="w-1.5 h-1.5 rounded-full bg-accent" />
              <span className="tabular-nums">
                {sessionLoading
                  ? "Đang khôi phục phiên…"
                  : isRequestingKeo
                    ? "Đang xử lý lượt gieo…"
                    : `Phiên gieo: ${throwCount}/3 lượt`}
              </span>
            </div>

            {sessionReady && throwCount >= 3 && (
              <button
                type="button"
                disabled={isCasting || isRequestingKeo}
                onClick={handleNewSession}
                className="tltl-btn-secondary min-h-10 px-3.5 text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Bắt đầu phiên mới</span>
              </button>
            )}

            {isLoggedIn && !sessionReady && !sessionLoading && (
              <button
                type="button"
                onClick={() => setSessionReload((value) => value + 1)}
                className="tltl-btn-secondary min-h-10 px-3.5 text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Tải lại</span>
              </button>
            )}
          </div>
        </div>

        {/* Header Title */}
        <header className="space-y-1.5">
          <h1
            tabIndex={-1}
            className="xinkeo-page-title font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink"
          >
            Xin keo âm dương
          </h1>
          <p className="text-sm sm:text-base text-muted leading-relaxed max-w-2xl">
            Chọn điều bạn muốn suy ngẫm và gieo hai mảnh keo. Mỗi phiên có tối
            đa 3 lượt; kết quả chỉ mang tính tham khảo văn hóa.
          </p>
        </header>

        {requestError && (
          <p
            role="status"
            className="rounded-xl border border-accent/30 bg-accent/5 px-4 py-3 text-sm text-ink"
          >
            {requestError}
          </p>
        )}
        {drawId && isLoggedIn && (
          <p className="rounded-xl border border-line bg-surface px-4 py-3 text-sm text-muted">
            Bạn đang mở xin keo từ một lượt xin xăm. Máy chủ sẽ kiểm tra quyền
            truy cập khi tạo phiên liên kết.
          </p>
        )}

        {/* Two Column Layout: Left (Khởi tâm) | Right (Khay keo) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
          {/* Left Column (5 cols) */}
          <div className="lg:col-span-5 space-y-4">
            <section className="xinkeo-panel space-y-4">
              <div className="space-y-1">
                <h2 className="font-display text-lg font-semibold text-ink">
                  {requiresLogin ? "Chủ đề chiêm nghiệm" : "Khởi tâm tịnh niệm"}
                </h2>
                <p className="text-sm text-muted leading-relaxed">
                  {requiresLogin
                    ? "Bốn chủ đề gợi mở sẵn có khi bạn mở phiên gieo keo."
                    : "Chọn chủ đề và ghi lại điều bạn đang trăn trở trước khi gieo."}
                </p>
              </div>

              {requiresLogin ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-2.5">
                    {KEO_TOPICS.map((topic) => {
                      const TopicIcon = KEO_TOPIC_ICONS[topic.id];
                      return (
                        <div key={topic.id} className="xinkeo-topic-preview">
                          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface text-accent border border-line">
                            <TopicIcon
                              className="w-4 h-4"
                              aria-hidden="true"
                            />
                          </span>
                          <span className="text-sm font-medium leading-snug">
                            {topic.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <ul className="space-y-2 rounded-xl border border-line bg-surface-soft/45 px-3.5 py-3 text-xs text-muted leading-relaxed">
                    <li className="flex items-start gap-2">
                      <Check
                        className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>
                        Lưu trọn vẹn phiên gieo tối đa 3 lượt để xem lại bất kỳ
                        lúc nào.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check
                        className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>
                        Có thể liên kết trực tiếp với một lượt rút thẻ Xin xăm.
                      </span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check
                        className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>
                        Nhận 1 lượt góc nhìn từ AI miễn phí mỗi ngày sau khi mở
                        kết quả.
                      </span>
                    </li>
                  </ul>

                  <button
                    type="button"
                    onClick={onGoToLogin}
                    disabled={!onGoToLogin}
                    className="tltl-btn-primary w-full min-h-12 disabled:opacity-50"
                  >
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                    <span>Đăng nhập để bắt đầu gieo keo</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* Topic Selector */}
                  <div className="grid grid-cols-2 gap-2.5">
                    {KEO_TOPICS.map((topic) => {
                      const isSelected = selectedTopic === topic.id;
                      const TopicIcon = KEO_TOPIC_ICONS[topic.id];
                      return (
                        <button
                          key={topic.id}
                          type="button"
                          aria-pressed={isSelected}
                          disabled={isSessionLocked}
                          onClick={() => setSelectedTopic(topic.id)}
                          className={`xinkeo-topic-card ${
                            isSelected ? "xinkeo-topic-card--active" : ""
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <TopicIcon
                              className="w-4 h-4 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="text-xs sm:text-sm font-medium leading-snug">
                              {topic.label}
                            </span>
                          </span>
                          {isSelected && (
                            <Check
                              className="w-4 h-4 shrink-0 text-accent"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {/* Wish Input & Quick Prompts */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="keo-reflection"
                        className="text-sm font-medium text-ink"
                      >
                        Điều bạn mong muốn{" "}
                        <span className="font-normal text-muted text-xs">
                          (không bắt buộc)
                        </span>
                      </label>
                      <button
                        type="button"
                        disabled={isSessionLocked}
                        onClick={() =>
                          setShowPromptSuggestions((value) => !value)
                        }
                        aria-expanded={showPromptSuggestions}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium text-accent hover:bg-accent/10 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {showPromptSuggestions ? "Ẩn gợi ý" : "Gợi ý nhanh"}
                        </span>
                      </button>
                    </div>

                    {showPromptSuggestions && !isSessionLocked && (
                      <div className="grid grid-cols-1 gap-2 rounded-xl border border-line bg-surface-soft/50 p-2.5">
                        {topicPrompts.map((prompt) => (
                          <button
                            key={prompt.id}
                            type="button"
                            onClick={() => {
                              setReflectionText(prompt.wish);
                              setShowPromptSuggestions(false);
                            }}
                            className="rounded-lg border border-line bg-surface px-3 py-2 text-left text-xs hover:border-accent/45 transition-colors cursor-pointer"
                          >
                            <span className="block font-semibold text-ink">
                              {prompt.label}
                            </span>
                            <span className="mt-0.5 block text-muted leading-relaxed">
                              {prompt.wish}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    <textarea
                      id="keo-reflection"
                      rows={3}
                      maxLength={1800}
                      value={reflectionText}
                      onChange={(e) => setReflectionText(e.target.value)}
                      disabled={isSessionLocked}
                      placeholder={selectedTopicOption.placeholder}
                      className="xinkeo-textarea"
                    />

                    <div className="flex items-center justify-between gap-2 text-xs text-muted">
                      <span className="tabular-nums">
                        {reflectionText.length}/1800 ký tự
                      </span>
                      <button
                        type="button"
                        disabled={isSessionLocked || !reflectionText.length}
                        onClick={() => setReflectionText("")}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-2.5 font-medium text-muted hover:text-accent hover:bg-accent/5 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Xóa nội dung</span>
                      </button>
                    </div>

                    <SchoolSupportNotice text={reflectionText} />
                  </div>
                </div>
              )}
            </section>

            {/* Cultural Context Box */}
            <details className="rounded-2xl bg-surface/70 border border-line p-4 lg:hidden">
              <summary className="cursor-pointer text-sm font-semibold text-accent">
                Vì sao dùng hai mảnh keo?
              </summary>
              <p className="mt-2 text-sm text-muted leading-relaxed">
                Hai mảnh keo có mặt cong và mặt phẳng, tượng trưng cho âm và
                dương trong văn hóa dân gian.
              </p>
              {onGoToCulture && (
                <button
                  type="button"
                  onClick={onGoToCulture}
                  className="tltl-btn-ghost mt-2 px-0 text-sm text-accent"
                >
                  <span>Tìm hiểu tục gieo keo</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </details>

            <div className="hidden rounded-2xl bg-surface/70 border border-line p-5 lg:flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-xl bg-surface border border-line flex items-center justify-center text-accent shrink-0 mt-0.5">
                <BookOpen className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="space-y-1.5 text-xs">
                <h3 className="font-display font-semibold text-sm text-ink">
                  Triết lý âm dương trong văn hóa Việt
                </h3>
                <p className="text-muted leading-relaxed">
                  Hai mảnh keo gỗ hình trăng khuyết thể hiện sự vận động không
                  ngừng của trời đất và lòng người.
                </p>
                {onGoToCulture && (
                  <button
                    type="button"
                    onClick={onGoToCulture}
                    className="tltl-btn-ghost h-auto min-h-0 px-0 py-1 text-xs font-semibold text-accent"
                  >
                    <span>Tìm hiểu tục gieo keo</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right Column (7 cols): Sacred Altar Tray */}
          <div className="min-w-0 lg:col-span-7 lg:sticky lg:top-24 self-start">
            <section className="xinkeo-panel space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-lg font-semibold text-ink">
                  Khay keo âm dương
                </h2>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    aria-pressed={soundOn}
                    onClick={() => setSoundOn((value) => !value)}
                    className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line bg-surface px-3 text-xs font-medium text-ink hover:border-accent/45 transition-colors cursor-pointer"
                  >
                    {soundOn ? (
                      <Volume2
                        className="w-3.5 h-3.5 text-accent"
                        aria-hidden="true"
                      />
                    ) : (
                      <VolumeX
                        className="w-3.5 h-3.5 text-muted"
                        aria-hidden="true"
                      />
                    )}
                    <span>{soundOn ? "Âm thanh gỗ · Bật" : "Âm thanh gỗ · Tắt"}</span>
                  </button>

                  <span
                    className={`inline-flex min-h-10 items-center rounded-full border px-3 text-xs font-medium transition-colors ${
                      castResult
                        ? "border-accent/35 bg-accent/10 text-accent"
                        : "border-line bg-surface-soft/50 text-muted"
                    }`}
                  >
                    {isRequestingKeo
                      ? "Đang xác nhận…"
                      : isCasting
                        ? "Đang gieo keo…"
                        : castResult
                          ? `${castResult.statusLabel} · Lượt ${castResult.throwNumber}/3`
                          : "Tĩnh lặng"}
                  </span>
                </div>
              </div>

              {/* Sacred Altar Tray */}
              <div
                id="keo-altar-tray"
                className={`xinkeo-altar-tray ${
                  isCasting ? "xinkeo-altar-tray--casting" : ""
                }`}
              >
                <div
                  className={`xinkeo-mat ${isCasting ? "anim-keo-tray-impact" : ""}`}
                >
                  <div
                    className="flex items-center justify-center gap-3 sm:gap-6 py-2"
                    aria-live="polite"
                  >
                    {/* Keo Piece 1 */}
                    <CrescentKeoPiece
                      side={landingResult ? landingResult.piece1 : "duong"}
                      mirror
                      rotationClass={
                        landingResult
                          ? landingResult.piece1 === "am"
                            ? "rotate-12"
                            : "-rotate-12"
                          : "rotate-6"
                      }
                      isCasting={isCasting}
                      hasCast={!!castResult}
                      animClass="anim-keo-toss-left"
                      shadowClass="anim-keo-shadow-left"
                      settledClass="keo-settled-left"
                      settledShadowClass="keo-shadow-settled-left"
                      onSettle={() => motionRef.current?.settle("left")}
                    />

                    {/* Keo Piece 2 */}
                    <CrescentKeoPiece
                      side={landingResult ? landingResult.piece2 : "duong"}
                      rotationClass={
                        landingResult
                          ? landingResult.piece2 === "am"
                            ? "-rotate-12"
                            : "rotate-12"
                          : "-rotate-6"
                      }
                      isCasting={isCasting}
                      hasCast={!!castResult}
                      animClass="anim-keo-toss-right"
                      shadowClass="anim-keo-shadow-right"
                      settledClass="keo-settled-right"
                      settledShadowClass="keo-shadow-settled-right"
                      onSettle={() => motionRef.current?.settle("right")}
                    />
                  </div>

                  <div className="h-px w-24 mx-auto bg-line/80 my-3.5" />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-muted">
                    <div className="flex items-center justify-center gap-2 rounded-full border border-line/70 bg-surface-soft/55 px-3 py-1.5">
                      <span
                        className="w-2 h-2 shrink-0 rounded-full bg-rose-500"
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        <strong className="text-ink">Mặt cong (Dương / Úp)</strong>
                      </span>
                    </div>
                    <div className="flex items-center justify-center gap-2 rounded-full border border-line/70 bg-surface-soft/55 px-3 py-1.5">
                      <span
                        className="w-2 h-2 shrink-0 rounded-full bg-amber-400"
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        <strong className="text-ink">Mặt phẳng (Âm / Ngửa)</strong>
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Control */}
              {requiresLogin ? (
                <div className="space-y-2.5 text-center">
                  <p className="text-xs text-muted leading-relaxed">
                    Bạn cần đăng nhập ở bên trái để bắt đầu phiên 3 lượt và mở
                    luận giải AI.
                  </p>
                  <button
                    type="button"
                    id="keo-cast-action"
                    onClick={onGoToLogin}
                    disabled={!onGoToLogin}
                    className="tltl-btn-secondary w-full min-h-12 disabled:opacity-50"
                  >
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                    <span>Đăng nhập để mở phiên gieo</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5 text-center">
                  <button
                    type="button"
                    id="keo-cast-action"
                    onClick={handleCastKeo}
                    disabled={
                      isCasting ||
                      isRequestingKeo ||
                      sessionLoading ||
                      !sessionReady ||
                      throwCount >= 3
                    }
                    className="tltl-btn-primary w-full min-h-13 text-sm sm:text-base disabled:opacity-55 disabled:cursor-not-allowed"
                  >
                    <Sparkles
                      className={`w-4 h-4 ${isCasting ? "animate-spin" : ""}`}
                      aria-hidden="true"
                    />
                    <span>
                      {isRequestingKeo
                        ? "Đang xác nhận lượt gieo…"
                        : isCasting
                          ? "Đang gieo keo…"
                          : castResult
                            ? throwCount < 3
                              ? `Gieo tiếp lượt ${throwCount + 1}/3`
                              : "Đã gieo đủ 3 lượt"
                            : "Gieo keo âm dương"}
                    </span>
                  </button>
                  <p className="text-xs text-muted">
                    {throwCount >= 3
                      ? "Xem kết quả bên dưới hoặc chọn Bắt đầu phiên mới."
                      : "Hít một hơi sâu và thả lỏng trước khi gieo."}
                  </p>
                </div>
              )}
            </section>
          </div>
        </div>

        {/* Result or Reference of 3 Outcomes */}
        <section
          id="keo-result"
          aria-live="polite"
          className="scroll-mt-24 pt-1"
        >
          {castResult ? (
            <div className="xinkeo-result-card space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-line">
                <h2 className="font-display text-xl font-semibold text-ink">
                  Kết quả phiên gieo
                </h2>
                <span
                  className={`inline-flex items-center self-start sm:self-auto rounded-full px-3.5 py-1 text-xs font-semibold ${castResult.badgeColor}`}
                >
                  {castResult.statusLabel}
                </span>
              </div>

              <div className="space-y-2.5">
                <p className="text-sm text-muted">
                  {castHistory.length > 1
                    ? "Chọn một lượt để xem lại kết quả và hai mặt keo."
                    : "Các lượt gieo trong phiên sẽ được lưu tại đây."}
                </p>
                <div
                  role="group"
                  aria-label="Lịch sử gieo keo"
                  className="grid gap-2 sm:grid-cols-3"
                >
                  {castHistory.map((item) => {
                    const selected = item.id === castResult.id;
                    const label =
                      item.type === "nhi-am"
                        ? "Nhị Âm"
                        : item.type === "nhi-duong"
                          ? "Nhị Dương"
                          : "Âm Dương";
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={selected}
                        disabled={
                          isCasting || isRequestingKeo || sessionLoading
                        }
                        onClick={() => {
                          if (requestLockRef.current) return;
                          setCastResult(item);
                          setLandingResult(item);
                        }}
                        className={`flex min-h-12 items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60 ${
                          selected
                            ? "border-accent bg-accent/10 text-accent"
                            : "border-line text-ink hover:border-accent/60"
                        }`}
                      >
                        <span className="text-xs tabular-nums">
                          Lượt {item.throwNumber}
                        </span>
                        <strong>{label}</strong>
                        {selected && (
                          <Check
                            aria-hidden="true"
                            className="ml-auto size-4 shrink-0"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="max-w-3xl space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <h3 className="font-display font-bold text-2xl sm:text-3xl text-ink">
                      {castResult.title}
                    </h3>
                    {castResult.subTitle ? (
                      <span className="text-xs text-muted font-medium">
                        ({castResult.subTitle})
                      </span>
                    ) : null}
                  </div>

                  <div className="xinkeo-seal-stamp" aria-hidden="true">
                    <div className="xinkeo-seal-stamp-inner font-serif">
                      <span>
                        {castResult.type === "nhat-am-nhat-duong"
                          ? "ĐẮC KEO"
                          : castResult.type === "nhi-duong"
                            ? "KEO TIẾU"
                            : "TỊNH TRÍ"}
                      </span>
                      <span className="w-1 h-1 rounded-full bg-current opacity-60" />
                      <span>
                        {castResult.type === "nhat-am-nhat-duong"
                          ? "HÒA HỢP"
                          : castResult.type === "nhi-duong"
                            ? "HOAN HỶ"
                            : "QUY TÂM"}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Message Couplet */}
                <div className="rounded-2xl border-l-4 border-amber-600 bg-gradient-to-r from-amber-500/10 via-amber-500/[0.04] to-transparent p-4 sm:p-5 space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-serif font-semibold text-accent">
                    <Sparkles
                      className="w-3.5 h-3.5 text-amber-600"
                      aria-hidden="true"
                    />
                    <span>Thông điệp khai mở</span>
                  </div>
                  <p className="font-serif text-base sm:text-lg text-ink font-medium leading-relaxed italic">
                    {castResult.type === "nhat-am-nhat-duong"
                      ? "“Một mảnh ngửa, một mảnh úp — Âm dương hòa hợp, trời đất giao thoa. Vạn sự khởi từ tâm, tâm an ắt vạn sự định.”"
                      : castResult.type === "nhi-duong"
                        ? "“Hai mảnh cùng sấp — Nụ cười hoan hỷ nhưng duyên cơ chưa hội đủ. Hãy lắng lòng suy xét, chớ nóng vội bước vội.”"
                        : "“Hai mảnh cùng ngửa — Vạn vật quy tịnh, tiền nhân khuyên ta tạm dừng chân soi xét kỹ lưỡng trước khi quyết định.”"}
                  </p>
                </div>

                {/* Intention & Guidance */}
                <div className="rounded-2xl border border-line bg-surface-soft/50 p-5 sm:p-6 text-sm text-ink leading-relaxed space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/70 pb-3 text-xs text-muted">
                    <span>
                      Chủ đề chiêm nghiệm:{" "}
                      <strong className="text-ink">{selectedTopicLabel}</strong>
                    </span>
                    <span className="tabular-nums">
                      Đang xem lượt {castResult.throwNumber}/3
                    </span>
                  </div>

                  {reflectionText.trim() && (
                    <div className="rounded-xl border border-line bg-surface p-3.5 text-xs sm:text-sm leading-relaxed">
                      <span className="font-semibold text-accent block mb-1">
                        Tâm nguyện bạn gửi gắm:
                      </span>
                      <p className="italic text-ink/85 whitespace-pre-wrap [overflow-wrap:anywhere]">
                        “{reflectionText.trim()}”
                      </p>
                    </div>
                  )}

                  <div>
                    <strong className="font-serif text-sm font-semibold text-accent block mb-1">
                      Gợi mở từ kết quả và chủ đề:
                    </strong>
                    <p className="text-sm text-ink/90 leading-relaxed">
                      {castResult.guidance}
                    </p>
                  </div>

                  {castResult.proverb && (
                    <div className="border-t border-line/70 pt-3.5">
                      <strong className="font-serif text-xs font-semibold text-accent block mb-1">
                        Ca dao / Thành ngữ tham chiếu:
                      </strong>
                      <blockquote className="italic font-serif text-ink text-sm sm:text-base">
                        “{castResult.proverb.content}”
                      </blockquote>
                      <p className="mt-1 text-xs text-muted leading-relaxed">
                        {castResult.proverb.meaning}
                      </p>
                    </div>
                  )}
                </div>

                {isReadingAiEnabledInBuild(
                  import.meta.env.PROD,
                  import.meta.env.VITE_READING_AI_ENABLED,
                ) &&
                  isLoggedIn &&
                  sessionReady &&
                  sessionId &&
                  !isCasting &&
                  !isRequestingKeo &&
                  !sessionLoading && (
                    <KeoReading
                      sessionId={sessionId}
                      throwId={castResult.id}
                      generation={getSessionGeneration()}
                      initialReading={castResult.aiExplanation}
                      onGoToMembership={onGoToMembership}
                    />
                  )}

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-3">
                  {throwCount >= 3 ? (
                    <button
                      type="button"
                      onClick={handleNewSession}
                      disabled={isCasting || isRequestingKeo}
                      className="tltl-btn-primary disabled:opacity-55"
                    >
                      <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      <span>Bắt đầu phiên mới</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const trayEl =
                          document.getElementById("keo-cast-action");
                        if (trayEl) {
                          trayEl.focus({ preventScroll: true });
                          trayEl.scrollIntoView({
                            behavior: window.matchMedia(
                              "(prefers-reduced-motion: reduce)",
                            ).matches
                              ? "instant"
                              : "smooth",
                            block: "center",
                          });
                        }
                      }}
                      className="tltl-btn-secondary"
                    >
                      <ArrowUp className="w-4 h-4" aria-hidden="true" />
                      <span>Về khay gieo · Lượt {throwCount + 1}/3</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleCopyResult}
                    className="tltl-btn-secondary"
                  >
                    {copyStatus === "copied" ? (
                      <Check
                        className="w-4 h-4 text-emerald-600"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy className="w-4 h-4" aria-hidden="true" />
                    )}
                    <span>
                      {copyStatus === "copied"
                        ? "Đã chép kết quả"
                        : copyStatus === "error"
                          ? "Không chép được"
                          : "Chép kết quả"}
                    </span>
                  </button>

                  {onGoToCulture && (
                    <button
                      type="button"
                      onClick={onGoToCulture}
                      className="tltl-btn-ghost"
                    >
                      <BookOpen className="w-4 h-4" aria-hidden="true" />
                      <span>Đọc bài khảo cứu tục gieo keo</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="xinkeo-panel space-y-4">
              <div className="flex items-center gap-2 text-accent">
                <BookOpen className="w-4 h-4" aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold text-ink">
                  Ý nghĩa ba thế keo
                </h2>
              </div>
              <p className="text-sm text-muted leading-relaxed">
                Mỗi lượt gieo tạo thành một trong ba thế keo theo quy ước dân
                gian để bạn tự soi chiếu.
              </p>
              {catalogError ? (
                <p className="text-sm text-muted" role="status">
                  {catalogError}
                </p>
              ) : outcomeCatalog.length === 0 ? (
                <p className="text-sm text-muted" role="status">
                  Đang tải nội dung các thế keo…
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {outcomeCatalog.map((outcome) => (
                    <div
                      key={outcome.result}
                      className="xinkeo-catalog-card space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display font-semibold text-sm text-ink">
                          {outcome.title}
                        </h3>
                        <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-surface text-muted border border-line">
                          {outcome.statusLabel}
                        </span>
                      </div>
                      <p className="text-xs text-ink/85 leading-relaxed">
                        {outcome.meaning}
                      </p>
                      <p className="text-xs text-muted leading-relaxed">
                        {outcome.guidance}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Recent Sessions History (Signed-in Members) */}
        {isLoggedIn && matchingRecentSessions.length > 0 && (
          <section className="xinkeo-panel space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-accent">
                <History className="w-4 h-4" aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold text-ink">
                  Các phiên xin keo gần đây
                </h2>
              </div>
              {recentLoading && (
                <span className="text-xs text-muted">Đang cập nhật…</span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-muted">
              Chọn một phiên để xem lại toàn bộ lượt gieo và góc nhìn từ AI đã
              lưu (không tốn thêm lượt).
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {matchingRecentSessions.map((item) => {
                const parsed = parseKeoSessionQuestion(item.question);
                const formattedDate = formatKeoSessionDate(item.createdAt);
                const isActive = item.id === sessionId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={isCasting || isRequestingKeo || sessionLoading}
                    aria-current={isActive ? "true" : undefined}
                    onClick={() => handleSelectRecentSession(item.id)}
                    className={`xinkeo-history-card ${
                      isActive ? "xinkeo-history-card--active" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-accent truncate">
                        {parsed.topicLabel}
                      </span>
                      <span className="shrink-0 rounded-full border border-line bg-surface-soft/70 px-2 py-0.5 text-[11px] font-medium text-muted tabular-nums">
                        {item.throws.length}/3 lượt
                      </span>
                    </div>
                    {parsed.wish ? (
                      <p className="text-xs text-ink/85 line-clamp-2 leading-relaxed">
                        “{parsed.wish}”
                      </p>
                    ) : (
                      <p className="text-xs text-muted italic">
                        Không ghi kèm tâm nguyện
                      </p>
                    )}
                    <div className="mt-auto flex items-center justify-between gap-2 pt-1 text-[11px] text-muted">
                      <span>{formattedDate || "Phiên đã lưu"}</span>
                      {isActive && (
                        <span className="font-semibold text-accent">
                          Đang mở
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Calm Transparency Note */}
        <div className="rounded-2xl border border-line bg-surface/80 p-4 flex items-start gap-3 text-xs text-muted leading-relaxed">
          <Info
            className="w-4 h-4 text-accent shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div>
            <span className="font-semibold text-ink">
              Lưu ý từ Tin Lắm Tâm Linh:{" "}
            </span>
            Đây là hoạt động tương tác mang tính biểu tượng văn hóa dân gian.
            Nền tảng tôn trọng tự do tâm thức, không khuyến khích mê tín, không
            dự đoán tương lai và không bao giờ yêu cầu trả phí để gieo lại.
          </div>
        </div>
      </main>
    </div>
  );
};

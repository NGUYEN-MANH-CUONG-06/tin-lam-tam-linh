import "../styles/XamMotion.css";
import "../styles/XinXamScreen.css";
import { XamTube } from "../components/XamTube";
import React, { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  ExternalLink,
  Flame,
  Flower2,
  Home,
  Info,
  Lightbulb,
  Maximize2,
  Minimize2,
  RotateCcw,
  Scale,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
} from "lucide-react";
import { AppDialog } from "../components/AppDialog";
import { SchoolSupportNotice } from "../components/SchoolSupportNotice";
import { XamReading } from "../components/XamReading";
import { TopicType, XinXamResult } from "../data/xinXamData";
import {
  drawXinXam,
  loadXinXamAvailability,
  loadXinXamOptions,
  type XinXamAvailability,
} from "../data/reflectionService";
import {
  XIN_XAM_STEP2_PRINCIPLES,
  formatXamAvailabilitySummary,
  formatXamShareText,
  getTopicQuestionPrompts,
} from "../data/xinXamScreenData";
import { canReadDraw, isReadingAiEnabledInBuild } from "../lib/xamReading";
import { ApiError, getSessionGeneration, isSessionCurrent } from "../lib/api";
import {
  isPublishableXamCard,
  normalizeXamPoemLines,
} from "../../../shared/xin-xam-publication.mjs";

export type XinXamDrawResult = XinXamResult & {
  drawId: string;
};

interface XinXamScreenProps {
  onBackToExperienceHome?: () => void;
  onGoToArticle?: (articleId: string) => void;
  onSaveToAccount?: (result: XinXamDrawResult) => boolean | Promise<boolean>;
  onGoToLogin?: () => void;
  onGoToExplore?: () => void;
  onGoToWish?: () => void;
  onGoToXinKeo?: (drawId: string) => void;
  onGoToDiary?: () => void;
  onGoToMembership?: () => void;
  isLoggedIn?: boolean;
  savedXamList?: {
    drawId?: string;
  }[];
}

const PRINCIPLE_ICON_MAP = {
  flame: Flame,
  compass: Compass,
  sun: Sun,
};

function renderStepTrack(currentStep: 1 | 2 | 3) {
  const steps: ReadonlyArray<{ num: 1 | 2 | 3; label: string }> = [
    { num: 1, label: "Khởi tâm nguyện" },
    { num: 2, label: "Rút thẻ" },
    { num: 3, label: "Chiêm nghiệm" },
  ];

  return (
    <ol className="xinxam-step-track" aria-label="Tiến trình xin xăm">
      {steps.map((item) => {
        const isActive = currentStep === item.num;
        const isDone = currentStep > item.num;
        return (
          <li
            key={item.num}
            aria-current={isActive ? "step" : undefined}
            className={`xinxam-step-pill ${
              isActive
                ? "xinxam-step-pill--active"
                : isDone
                  ? "xinxam-step-pill--done"
                  : ""
            }`}
          >
            {isDone && <Check className="h-3 w-3" aria-hidden="true" />}
            <span>
              {item.num}. {item.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export const XinXamScreen: React.FC<XinXamScreenProps> = ({
  onBackToExperienceHome,
  onSaveToAccount,
  onGoToLogin,
  onGoToExplore,
  onGoToWish,
  onGoToXinKeo,
  onGoToDiary,
  onGoToMembership,
  isLoggedIn = false,
  savedXamList,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const readingTitle = useRef<HTMLHeadingElement>(null);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const previousStep = useRef(step);

  useEffect(() => {
    if (previousStep.current !== step && step !== 3) {
      stepHeading.current?.focus({ preventScroll: true });
    }
    previousStep.current = step;
    if (step === 3 && readingTitle.current) {
      window.scrollTo({ top: 0, behavior: "instant" });
      readingTitle.current.focus({ preventScroll: true });
    }
  }, [step]);

  const [isZenMode, setIsZenMode] = useState(false);
  const [selectedRegion, setSelectedRegion] = useState<string>("");
  const [topicOptions, setTopicOptions] = useState<string[]>([]);
  const [selectedTopic, setSelectedTopic] = useState<TopicType>("");
  const [reflectionQuestion, setReflectionQuestion] = useState("");
  const [showQuestionPrompts, setShowQuestionPrompts] = useState(false);

  const [availability, setAvailability] = useState<XinXamAvailability | null>(null);
  const [availabilityLoading, setAvailabilityLoading] = useState(true);
  const [availabilityError, setAvailabilityError] = useState("");
  const [availabilityAttempt, setAvailabilityAttempt] = useState(0);
  const [catalogAttempt, retryCatalog] = useState(0);

  useEffect(() => {
    let active = true;
    setAvailabilityError("");
    setAvailabilityLoading(true);
    void loadXinXamOptions()
      .then(({ topics, regions, defaultRegion }) => {
        if (!active) return;
        if (!topics.length || !regions.length) throw new Error("Empty catalog");
        setTopicOptions(topics);
        setSelectedTopic((current) =>
          topics.includes(current) ? current : topics[0] || "",
        );
        setSelectedRegion((current) =>
          regions.includes(current)
            ? current
            : regions.includes(defaultRegion)
              ? defaultRegion
              : regions[0],
        );
      })
      .catch(() => {
        if (!active) return;
        setAvailabilityError("Chưa tải được danh mục Xin xăm từ máy chủ.");
        setAvailabilityLoading(false);
      });

    return () => {
      active = false;
    };
  }, [catalogAttempt]);

  useEffect(() => {
    if (!selectedTopic) return;
    let active = true;
    const controller = new AbortController();

    setAvailability(null);
    setAvailabilityLoading(true);
    setAvailabilityError("");

    if (!selectedRegion) return;
    void loadXinXamAvailability(selectedRegion, selectedTopic, {
      signal: controller.signal,
    })
      .then((result) => {
        if (!active) return;
        setAvailability(result);
      })
      .catch(() => {
        if (!active) return;
        setAvailabilityError(
          "Chưa kết nối được. Bạn hãy kiểm tra mạng rồi thử lại.",
        );
      })
      .finally(() => {
        if (active) {
          setAvailabilityLoading(false);
        }
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [selectedRegion, selectedTopic, availabilityAttempt]);

  const availabilityMatchesSelection =
    availability?.region === selectedRegion &&
    availability?.topic === selectedTopic;

  const canContinueDraw =
    topicOptions.includes(selectedTopic) &&
    !availabilityLoading &&
    !availabilityError &&
    availabilityMatchesSelection &&
    availability?.available === true &&
    availability.count > 0;

  const availabilitySummary = formatXamAvailabilitySummary({
    loading: availabilityLoading,
    error: Boolean(availabilityError),
    count: availabilityMatchesSelection ? availability?.count : null,
    available: availabilityMatchesSelection ? availability?.available : false,
    topic: selectedTopic,
  });

  // Step 2 Interactive States
  const [drawPhase, setDrawPhase] = useState<"idle" | "shaking" | "dropped">("idle");
  const [isShaking, setIsShaking] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Step 3 States
  const [readingSession, setReadingSession] = useState(-1);
  const [currentDrawId, setCurrentDrawId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">("idle");
  const saveOwner = useRef<symbol | null>(null);

  useEffect(() => {
    setSaving(false);
    setSaveError("");
    setCopyState("idle");
    return () => {
      saveOwner.current = null;
    };
  }, [currentDrawId, isLoggedIn]);

  const [saveError, setSaveError] = useState("");
  const [drawNotice, setDrawNotice] = useState("");

  const drawTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestLockRef = useRef(false);
  const [isRequestingDraw, setIsRequestingDraw] = useState(false);
  const drawRequestVersionRef = useRef(0);
  const drawRequestControllerRef = useRef<AbortController | null>(null);
  const drawRequestTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [currentResult, setCurrentResult] = useState<XinXamResult | null>(null);
  const lastSelectedTopicRef = useRef(selectedTopic);

  const [soundOn, setSoundOn] = useState(true);
  const audio = useRef<AudioContext | null>(null);

  const silence = () => {
    const ctx = audio.current;
    audio.current = null;
    if (ctx && ctx.state !== "closed") void ctx.close().catch(() => {});
  };

  // Hai tần số cộng hưởng ngắn cho mỗi lần thẻ tre va nhau.
  const strike = (ctx: AudioContext, at: number, pitch: number, level: number) => {
    for (const ratio of [1, 2.36]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.setValueAtTime(pitch * ratio, at);
      osc.frequency.exponentialRampToValueAtTime(pitch * ratio * 0.93, at + 0.04);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(level / ratio, at + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.085 / ratio);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + 0.09);
    }
  };

  const playBambooRattle = (reduced: boolean) => {
    if (!soundOn || !window.AudioContext) return;
    try {
      if (!audio.current || audio.current.state === "closed") {
        audio.current = new AudioContext();
      }
      const ctx = audio.current;
      if (ctx.state === "suspended") void ctx.resume().catch(() => {});
      const start = ctx.currentTime;
      for (let i = 0; i < (reduced ? 1 : 6); i++) {
        const at = start + (reduced ? 0.01 : 0.164 + i * 0.25);
        strike(ctx, at, 680 + ((i * 71) % 220), 0.064);
        strike(ctx, at + 0.019, 1030 - i * 31, 0.041);
        strike(ctx, at + 0.042, 492 + i * 23, 0.036);
      }
    } catch {
      silence();
    }
  };

  const playStickRisenSound = () => {
    const ctx = audio.current;
    if (!ctx) return;
    try {
      if (ctx.state !== "running") return;
      strike(ctx, ctx.currentTime, 725, 0.06);
      strike(ctx, ctx.currentTime + 0.075, 1180, 0.05);
    } catch {
      silence();
    }
  };

  const cancelDrawRequest = () => {
    silence();
    drawRequestVersionRef.current += 1;

    drawRequestControllerRef.current?.abort();
    drawRequestControllerRef.current = null;

    if (drawRequestTimeoutRef.current !== null) {
      clearTimeout(drawRequestTimeoutRef.current);
      drawRequestTimeoutRef.current = null;
    }

    if (drawTimerRef.current !== null) {
      clearTimeout(drawTimerRef.current);
      drawTimerRef.current = null;
    }

    if (holdTimerRef.current !== null) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    requestLockRef.current = false;
  };

  const returnToTopicSelection = () => {
    cancelDrawRequest();
    setCurrentResult(null);
    setCurrentDrawId(null);
    setStep(1);
    setSaveError("");
    setDrawNotice("");
    setCopyState("idle");
  };

  useEffect(() => {
    if (lastSelectedTopicRef.current === selectedTopic) return;
    lastSelectedTopicRef.current = selectedTopic;
    cancelDrawRequest();

    setCurrentResult(null);
    setCurrentDrawId(null);
    setIsRequestingDraw(false);
    setIsShaking(false);
    setDrawPhase("idle");
    setSaveError("");
    setDrawNotice("");
    setCopyState("idle");
  }, [selectedTopic]);

  useEffect(() => {
    if (step !== 2) {
      cancelDrawRequest();
      setIsRequestingDraw(false);
      silence();
      setIsShaking(false);
      setDrawPhase("idle");
    }
  }, [step]);

  useEffect(() => {
    return () => {
      cancelDrawRequest();
    };
  }, []);

  const handleStartDraw = async () => {
    if (step !== 2) return;

    if (!canContinueDraw) {
      setDrawNotice(
        "Lựa chọn này chưa sẵn sàng. Hãy quay lại bước chọn và kiểm tra thư viện.",
      );
      return;
    }

    if (requestLockRef.current || drawTimerRef.current !== null || isShaking) {
      return;
    }

    requestLockRef.current = true;

    const version = ++drawRequestVersionRef.current;
    const controller = new AbortController();
    drawRequestControllerRef.current = controller;

    let timedOut = false;

    setIsRequestingDraw(true);
    setCurrentResult(null);
    setCurrentDrawId(null);
    setIsShaking(true);
    setDrawPhase("shaking");
    setDrawNotice("");
    setSaveError("");

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    playBambooRattle(reducedMotion);
    if (!reducedMotion) {
      try {
        navigator.vibrate?.([50, 35, 50, 35, 70]);
      } catch {
        // Rung chỉ là hiệu ứng bổ trợ.
      }
    }

    const drawSession = getSessionGeneration();
    const minShakeMs = reducedMotion ? 200 : 1500;

    drawRequestTimeoutRef.current = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 12_000);

    let remote: Awaited<ReturnType<typeof drawXinXam>>;

    try {
      const [result] = await Promise.all([
        drawXinXam(
          selectedRegion,
          selectedTopic,
          reflectionQuestion.trim() || undefined,
          { signal: controller.signal },
        ),
        new Promise<void>((resolve) => {
          drawTimerRef.current = setTimeout(() => {
            if (version === drawRequestVersionRef.current) {
              drawTimerRef.current = null;
              setIsShaking(false);
            }
            resolve();
          }, minShakeMs);
        }),
      ]);
      remote = result;
    } catch (error) {
      if (version !== drawRequestVersionRef.current) return;
      if (drawTimerRef.current !== null) {
        clearTimeout(drawTimerRef.current);
        drawTimerRef.current = null;
      }

      silence();
      setIsShaking(false);
      setDrawPhase("idle");
      setDrawNotice(
        timedOut
          ? "Máy chủ phản hồi chậm. Chưa có kết quả được xác nhận để hiển thị. Bạn có thể thử lại."
          : error instanceof ApiError && error.status === 404
            ? "Chủ đề này hiện chưa mở được. Bạn có thể thử lại sau."
            : "Chưa lấy được thẻ. Bạn hãy kiểm tra kết nối rồi thử lại.",
      );

      setIsRequestingDraw(false);
      requestLockRef.current = false;
      return;
    } finally {
      if (version === drawRequestVersionRef.current) {
        if (drawRequestTimeoutRef.current !== null) {
          clearTimeout(drawRequestTimeoutRef.current);
          drawRequestTimeoutRef.current = null;
        }
        drawRequestControllerRef.current = null;
      }
    }

    if (version !== drawRequestVersionRef.current) return;

    if (controller.signal.aborted) {
      silence();
      setIsShaking(false);
      setDrawPhase("idle");
      setDrawNotice("Yêu cầu đã hết thời gian chờ. Hãy thử lại.");
      setIsRequestingDraw(false);
      requestLockRef.current = false;
      return;
    }

    const poemLines = normalizeXamPoemLines(remote?.poem || "");
    const publishable =
      remote &&
      isPublishableXamCard({
        active: remote.active,
        verified: remote.verified,
        editorial_status: remote.editorialStatus,
        editorial_metadata: remote.editorialMetadata,
        xam_type: remote.xamType,
        source: remote.source,
        poem: poemLines,
        interpretations: [remote.meaning, remote.advice],
      });

    if (!publishable || !remote.originalContent || !remote.interpretation) {
      silence();
      setIsShaking(false);
      setDrawPhase("idle");
      setDrawNotice("Lượt xin xăm chưa thể hoàn tất. Bạn hãy thử lại sau.");
      setIsRequestingDraw(false);
      requestLockRef.current = false;
      return;
    }

    const nextDrawId = remote.drawId || remote.id;

    const chosen: XinXamResult = {
      resultToken: remote.resultToken,
      reflectionQuestion: reflectionQuestion.trim(),
      metadata: remote.originalContent.metadata,
      aiExplanation: remote.aiExplanation || undefined,
      source: remote.source || "",
      verified: remote.verified,
      stickNumber: remote.stickNumber,
      region: remote.region as XinXamResult["region"],
      regionSub: remote.region,
      topic: selectedTopic,
      topicTag: remote.category || selectedTopic,
      title: `Thẻ xin xăm ${remote.stickNumber} — ${remote.classification}`,
      quote: remote.originalContent.poem || "",
      poem: {
        line1: poemLines[0],
        line2: poemLines[1],
        line3: poemLines[2],
        line4: poemLines[3],
      },
      sealText: remote.classification,
      fortuneType: remote.classification,
      category: remote.category,
      insight: remote.classification,
      reflectionParagraphs: [remote.originalContent.meaning],
      tips: [
        ...(remote.proverb
          ? [
              {
                title: "Thành ngữ hoặc tục ngữ đi cùng thẻ",
                desc: `“${remote.proverb.content}” — ${remote.proverb.meaning}`,
              },
            ]
          : []),
        {
          title: "Gợi ý chiêm nghiệm",
          desc: remote.originalContent.advice,
        },
        ...(remote.aiExplanation?.content?.trim()
          ? [
              {
                title: "Gợi ý do AI tạo",
                desc: remote.aiExplanation.content,
              },
            ]
          : []),
        {
          title: "Lưu ý tham khảo",
          desc: remote.interpretation.warning,
        },
      ],
      culturalAspect: "",
      relatedArticleId: "",
      relatedArticleTitle: "",
      microAction: {
        title: "",
        desc: "",
        duration: "",
      },
    };

    setIsRequestingDraw(false);
    setIsShaking(false);
    setDrawPhase("dropped");
    setCurrentResult(chosen);
    setReadingSession(drawSession);
    setCurrentDrawId(nextDrawId);
    requestLockRef.current = false;

    playStickRisenSound();

    setDrawNotice(
      isLoggedIn ? "" : "Kết quả chưa được lưu vào tài khoản.",
    );

    if (!reducedMotion) {
      try {
        navigator.vibrate?.([80]);
      } catch {
        // Rung chỉ là hiệu ứng bổ trợ.
      }
    }
  };

  const activateDraw = () => {
    if (!requestLockRef.current && !isShaking && drawTimerRef.current === null) {
      void handleStartDraw();
    }
  };

  const openTube = () => {
    if (requestLockRef.current || isRequestingDraw) return;
    if (drawPhase === "dropped" && currentResult) setStep(3);
    else activateDraw();
  };

  const isCardSaved =
    isLoggedIn &&
    currentDrawId !== null &&
    (savedXamList ?? []).some((item) => item.drawId === currentDrawId);

  const handleSaveResult = async () => {
    if (isCardSaved || saveOwner.current) return;
    setSaveError("");

    if (!currentDrawId || !currentResult) {
      setSaveError("Bạn hãy hoàn tất một lượt rút trước khi lưu.");
      return;
    }
    if (!onSaveToAccount) {
      setSaveError("Chức năng lưu chưa sẵn sàng trong phiên này.");
      return;
    }

    const owner = Symbol();
    saveOwner.current = owner;
    setSaving(true);
    try {
      const ok = await onSaveToAccount({ ...currentResult, drawId: currentDrawId });
      if (saveOwner.current === owner && isLoggedIn && !ok) {
        setSaveError("Chưa lưu được quẻ. Bạn hãy thử lại.");
      }
    } catch {
      if (saveOwner.current === owner) {
        setSaveError("Chưa lưu được quẻ. Bạn hãy thử lại.");
      }
    } finally {
      if (saveOwner.current === owner) {
        saveOwner.current = null;
        setSaving(false);
      }
    }
  };

  const handleCopySlip = async () => {
    if (!currentResult) return;
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(formatXamShareText(currentResult));
      setCopyState("copied");
    } catch {
      setCopyState("error");
    }
  };

  const poemJoined = currentResult?.poem
    ? [
        currentResult.poem.line1,
        currentResult.poem.line2,
        currentResult.poem.line3,
        currentResult.poem.line4,
      ]
        .join(" ")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase()
    : "";
  const quoteClean = (currentResult?.quote || "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
  const isDuplicatePoem = Boolean(
    poemJoined &&
      quoteClean &&
      (quoteClean === poemJoined ||
        poemJoined.includes(quoteClean) ||
        quoteClean.includes(poemJoined)),
  );

  const savedCount = savedXamList?.length ?? 0;
  const aiBuildEnabled = isReadingAiEnabledInBuild(
    import.meta.env.PROD,
    import.meta.env.VITE_READING_AI_ENABLED,
  );
  const realDrawUuid =
    currentDrawId && !currentDrawId.startsWith("guest:") ? currentDrawId : "";

  return (
    <div className={`screen-shell ${isZenMode ? "xinxam-zen-active" : ""}`}>
      <main
        className={`page-container py-5 sm:py-6 ${
          isZenMode ? "max-w-6xl" : "max-w-6xl"
        } transition-all duration-300`}
      >
        {isRequestingDraw && (
          <p
            role="status"
            className="mb-4 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-muted"
          >
            Đang chuẩn bị trải nghiệm…
          </p>
        )}

        {saveError && (
          <p
            role="alert"
            className="mb-4 rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-sm leading-relaxed text-danger"
          >
            {saveError}
          </p>
        )}

        {drawNotice && (
          <p
            role="status"
            className="mb-4 rounded-xl border border-line bg-surface px-4 py-3 text-sm leading-relaxed text-muted"
          >
            {drawNotice}
          </p>
        )}

        {/* =========================================================================
            BƯỚC 1: KHỞI TÂM NGUYỆN (2 CỘT ĐỒNG BỘ MÀN 1–5)
           ========================================================================= */}
        {step === 1 && (
          <div className="space-y-5 pb-8">
            <header className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                <nav aria-label="Đường dẫn" className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onBackToExperienceHome}
                    className="hover:text-accent cursor-pointer transition-colors"
                  >
                    Trải nghiệm
                  </button>
                  <span aria-hidden="true">/</span>
                  <span aria-current="page" className="font-semibold text-accent">
                    Xin xăm
                  </span>
                </nav>

                {renderStepTrack(1)}
              </div>

              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="space-y-1">
                  <h1
                    ref={stepHeading}
                    tabIndex={-1}
                    className="xinxam-page-title font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink"
                  >
                    Bạn đang băn khoăn điều gì?
                  </h1>
                  <p className="max-w-2xl text-xs sm:text-sm leading-relaxed text-muted">
                    Lắng lòng chọn một chủ đề. Bạn có thể viết thêm câu hỏi để
                    góc nhìn từ AI sát hơn với điều mình quan tâm.
                  </p>
                </div>

                {isLoggedIn && savedCount > 0 && onGoToDiary && (
                  <button
                    type="button"
                    onClick={onGoToDiary}
                    className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:border-accent hover:text-accent cursor-pointer"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                    <span>Đã lưu {savedCount} quẻ xăm · Góc của tôi</span>
                  </button>
                )}
              </div>
            </header>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8 items-start">
              {/* Cột trái: Chủ đề + Câu hỏi + Hành động */}
              <div className="lg:col-span-7">
                <div className="xinxam-panel space-y-5">
                  <fieldset className="min-w-0 space-y-3 border-0 p-0">
                    <legend className="font-display text-base font-semibold text-ink">
                      Chọn chủ đề
                    </legend>

                    {availabilityLoading && !topicOptions.length ? (
                      <>
                        <p role="status" className="sr-only">
                          Đang tải chủ đề…
                        </p>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-hidden="true">
                          {[0, 1, 2, 3].map((i) => (
                            <div key={i} className="xinxam-topic-skeleton" />
                          ))}
                        </div>
                      </>
                    ) : availabilityError && !topicOptions.length ? (
                      <div role="alert" className="xinxam-error-box">
                        <div className="flex items-start gap-2.5">
                          <AlertCircle
                            className="mt-0.5 h-5 w-5 shrink-0 text-accent"
                            aria-hidden="true"
                          />
                          <div>
                            <p className="text-sm font-semibold text-ink">
                              {availabilityError}
                            </p>
                            <p className="mt-0.5 text-xs text-muted">
                              Kiểm tra kết nối hoặc máy chủ API rồi thử tải lại danh mục.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => retryCatalog((n) => n + 1)}
                          className="tltl-btn-secondary"
                        >
                          <RotateCcw className="h-4 w-4" aria-hidden="true" />
                          <span>Thử lại</span>
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
                        {topicOptions.map((topic) => {
                          const isSelected = selectedTopic === topic;
                          return (
                            <label
                              key={topic}
                              className={`xinxam-topic-card ${
                                isSelected ? "xinxam-topic-card--active" : ""
                              }`}
                            >
                              <input
                                type="radio"
                                name="xam-topic"
                                value={topic}
                                checked={isSelected}
                                onChange={() => setSelectedTopic(topic)}
                                className="sr-only"
                              />
                              <span className="xinxam-topic-icon" aria-hidden="true">
                                {topic === "Học tập" ? (
                                  <BookOpen className="h-5 w-5" />
                                ) : topic === "Công việc" ? (
                                  <Briefcase className="h-5 w-5" />
                                ) : topic === "Gia đình" ? (
                                  <Home className="h-5 w-5" />
                                ) : (
                                  <Flower2 className="h-5 w-5" />
                                )}
                              </span>
                              <span className="font-display text-sm sm:text-base font-semibold leading-snug [overflow-wrap:anywhere]">
                                {topic}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </fieldset>

                  {/* Ô câu hỏi tùy chọn */}
                  <div className="space-y-2 border-t border-line pt-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="xin-xam-reflection-question"
                        className="font-display text-base font-semibold text-ink"
                      >
                        Câu hỏi của bạn{" "}
                        <span className="font-sans text-xs font-normal text-muted">
                          (không bắt buộc)
                        </span>
                      </label>

                      <button
                        type="button"
                        aria-expanded={showQuestionPrompts}
                        aria-controls="xinxam-question-prompts"
                        onClick={() => setShowQuestionPrompts((v) => !v)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-accent transition-colors hover:bg-accent/6 cursor-pointer"
                      >
                        <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{showQuestionPrompts ? "Ẩn gợi ý" : "Gợi ý câu hỏi"}</span>
                      </button>
                    </div>

                    <div
                      id="xinxam-question-prompts"
                      hidden={!showQuestionPrompts}
                      className="flex flex-wrap gap-2 rounded-xl border border-line bg-surface-soft/45 p-3"
                    >
                      {getTopicQuestionPrompts(selectedTopic).map((prompt) => (
                        <button
                          key={prompt.id}
                          type="button"
                          onClick={() => setReflectionQuestion(prompt.question)}
                          className="inline-flex min-h-10 items-center rounded-full border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent cursor-pointer"
                        >
                          {prompt.label}
                        </button>
                      ))}
                    </div>

                    <textarea
                      id="xin-xam-reflection-question"
                      aria-describedby="xam-privacy"
                      rows={4}
                      maxLength={2000}
                      value={reflectionQuestion}
                      onChange={(event) => setReflectionQuestion(event.target.value)}
                      placeholder="Ví dụ, mình nên cân nhắc điều gì trước khi quyết định?"
                      className="xinxam-textarea"
                    />

                    <SchoolSupportNotice text={reflectionQuestion} />

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                      <p id="xam-privacy">
                        Câu hỏi được gửi đến máy chủ để tạo luận giải. Vui lòng bỏ qua thông tin nhạy cảm.
                      </p>
                      <div className="flex items-center gap-3">
                        <span className="font-mono tabular-nums">
                          {reflectionQuestion.length}/2000
                        </span>
                        <button
                          type="button"
                          disabled={!reflectionQuestion.length}
                          onClick={() => setReflectionQuestion("")}
                          className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 font-medium text-muted transition-colors hover:text-accent disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Xóa nội dung</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Trạng thái kiểm tra availability khi đã có danh sách chủ đề */}
                  {topicOptions.length > 0 && availabilityError && (
                    <div role="alert" className="xinxam-error-box">
                      <span className="text-xs sm:text-sm text-ink">{availabilityError}</span>
                      <button
                        type="button"
                        onClick={() => setAvailabilityAttempt((n) => n + 1)}
                        className="tltl-btn-secondary"
                      >
                        <RotateCcw className="h-4 w-4" aria-hidden="true" />
                        <span>Thử lại</span>
                      </button>
                    </div>
                  )}

                  {!availabilityLoading &&
                    !availabilityError &&
                    availabilityMatchesSelection &&
                    !canContinueDraw && (
                      <p role="status" className="text-sm text-muted">
                        Chủ đề này hiện chưa mở được. Hãy chọn một chủ đề khác để tiếp tục.
                      </p>
                    )}

                  {/* Hàng nút thống nhất */}
                  <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-line pt-4">
                    {onBackToExperienceHome ? (
                      <button
                        type="button"
                        onClick={onBackToExperienceHome}
                        className="tltl-btn-secondary"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        <span>Quay lại</span>
                      </button>
                    ) : (
                      <span />
                    )}

                    <button
                      type="button"
                      disabled={!canContinueDraw}
                      onClick={() => {
                        if (!canContinueDraw) return;
                        setStep(2);
                        window.scrollTo({ top: 0, behavior: "auto" });
                      }}
                      className="tltl-btn-primary disabled:opacity-55 disabled:cursor-not-allowed"
                    >
                      <span>Tiếp tục rút thẻ</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Cột phải: Thẻ đồng hành + ống xăm SVG + trạng thái kho thẻ BE */}
              <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
                <div className="xinxam-companion-card">
                  <div className="xinxam-tube-stage">
                    <XamTube shaking={false} />
                    <span className="xinxam-tube-caption">
                      Ống xăm văn hóa · Vạn sự tùy duyên
                    </span>
                  </div>

                  <div className="space-y-3.5 p-5 sm:p-6">
                    <div
                      role="status"
                      className="rounded-xl border border-line bg-surface-soft/50 p-3.5"
                    >
                      <p
                        className={`text-sm font-semibold ${
                          availabilitySummary.tone === "ready"
                            ? "text-emerald-700 dark:text-emerald-300"
                            : availabilitySummary.tone === "error"
                              ? "text-accent"
                              : "text-ink"
                        }`}
                      >
                        {availabilitySummary.title}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-muted">
                        {availabilitySummary.detail}
                      </p>
                    </div>

                    <p className="text-xs sm:text-sm leading-relaxed text-muted">
                      Rút thẻ xăm gốc hoàn toàn miễn phí. Sau khi mở quẻ, bạn có
                      thể dùng góc nhìn từ AI để soi chiếu sâu hơn (1 lượt/ngày
                      miễn phí, gói Tâm An 10 lượt/ngày).
                    </p>

                    {onGoToWish && (
                      <button
                        type="button"
                        onClick={onGoToWish}
                        className="tltl-btn-ghost"
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Gửi gắm lời nguyện hoa đăng</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>
                </div>
              </aside>
            </div>

            <footer className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 text-xs leading-relaxed text-muted">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span>
                <strong className="text-ink">Lời nhắc:</strong> Lời quẻ là gợi ý
                văn hóa để suy ngẫm, không dự báo tương lai hoặc thay thế quyết
                định cá nhân.
              </span>
            </footer>
          </div>
        )}

        {/* =========================================================================
            BƯỚC 2: LẮNG ĐỘNG RÚT THẺ
           ========================================================================= */}
        {step === 2 && (
          <div className="space-y-6 pb-8">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <nav aria-label="Đường dẫn" className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onBackToExperienceHome ?? returnToTopicSelection}
                  className="min-h-10 hover:text-accent cursor-pointer transition-colors"
                >
                  Trải nghiệm
                </button>
                <span aria-hidden="true">/</span>
                <button
                  type="button"
                  onClick={returnToTopicSelection}
                  className="min-h-10 hover:text-accent cursor-pointer transition-colors"
                >
                  Xin xăm
                </button>
                <span aria-hidden="true">/</span>
                <span aria-current="page" className="font-semibold text-accent">
                  Rút thẻ
                </span>
              </nav>

              {renderStepTrack(2)}
            </div>

            <div className="mx-auto max-w-xl text-center space-y-2.5">
              <div className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs text-muted">
                <Flower2 className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                <span>
                  Chủ đề: <strong className="text-ink">{selectedTopic}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={returnToTopicSelection}
                  className="inline-flex min-h-8 items-center font-semibold text-accent hover:underline cursor-pointer"
                >
                  Đổi
                </button>
              </div>

              <h1
                ref={stepHeading}
                tabIndex={-1}
                className="xinxam-page-title font-display text-2xl sm:text-3xl font-semibold text-ink"
              >
                Lắng lòng và rút một thẻ xăm
              </h1>
              <p className="mx-auto max-w-md text-xs sm:text-sm leading-relaxed text-muted">
                Giữ hơi thở chậm rãi, tĩnh tâm trong khoảnh khắc ngắn để đón nhận
                thông điệp hôm nay.
              </p>

              <button
                type="button"
                aria-pressed={soundOn}
                aria-label="Âm thanh thẻ tre"
                className="tltl-btn-secondary"
                onClick={() => {
                  if (soundOn) silence();
                  setSoundOn(!soundOn);
                }}
              >
                Âm thanh thẻ tre · {soundOn ? "Bật" : "Tắt"}
              </button>
            </div>

            <div className="relative mx-auto max-w-xl py-1 text-center">
              <div className="relative mx-auto mb-4 flex h-64 w-full max-w-64 items-center justify-center sm:h-72 sm:max-w-72">
                <div
                  className={`tltl-halo pointer-events-none absolute inset-0 rounded-full blur-2xl transition-all duration-700 ${
                    drawPhase === "dropped"
                      ? "scale-110 bg-gradient-to-b from-amber-400/25 via-amber-500/15 to-transparent"
                      : isShaking
                        ? "animate-pulse bg-gradient-to-b from-amber-500/20 via-amber-500/10 to-transparent"
                        : "bg-gradient-to-b from-amber-500/10 via-amber-500/5 to-transparent"
                  }`}
                />
                <div className="absolute inset-3 rounded-full border border-line/50" />
                <div className="absolute inset-8 rounded-full border border-dashed border-line/40" />

                <div className="relative z-10 flex w-full flex-col items-center justify-center">
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={
                      drawPhase === "dropped"
                        ? `Mở thẻ số ${currentResult?.stickNumber}`
                        : "Lắc ống xăm"
                    }
                    aria-disabled={isShaking || isRequestingDraw}
                    onClick={openTube}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        if (!event.repeat) openTube();
                      }
                    }}
                    className={`tltl-tube relative flex select-none touch-manipulation flex-col items-center rounded-3xl focus-visible:outline-2 focus-visible:outline-accent ${
                      isShaking
                        ? "tltl-rock cursor-wait"
                        : isRequestingDraw
                          ? "cursor-wait"
                          : "cursor-pointer transition-transform duration-300 hover:scale-105 active:scale-95"
                    }`}
                    title={
                      isShaking
                        ? "Đang lắc ống xăm…"
                        : isRequestingDraw
                          ? "Đang chờ xác nhận thẻ…"
                          : drawPhase === "dropped"
                            ? `Mở thẻ số ${currentResult?.stickNumber ?? "—"}`
                            : "Chạm để lắc ống xăm"
                    }
                  >
                    <XamTube
                      shaking={isShaking}
                      result={drawPhase === "dropped" ? currentResult?.stickNumber : undefined}
                    />
                  </div>
                </div>
              </div>

              <p role="status" className="sr-only">
                {drawPhase === "dropped" && currentResult
                  ? `Đã rút thẻ xăm số ${currentResult.stickNumber}.`
                  : ""}
              </p>

              {drawPhase === "dropped" ? (
                <div key="receipt" className="tltl-receipt space-y-3">
                  <div className="space-y-1">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent/10 px-3 py-1 text-xs font-semibold text-accent">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Đã rút thẻ</span>
                    </span>
                    <h2 className="font-display text-xl sm:text-2xl font-semibold text-ink">
                      Thẻ xăm số {currentResult?.stickNumber ?? "—"}
                    </h2>
                    <p className="mx-auto max-w-md text-xs sm:text-sm text-muted">
                      Chạm vào ống xăm hoặc nhấn nút bên dưới để đọc lời quẻ.
                    </p>
                  </div>

                  <div className="mx-auto flex w-full max-w-sm flex-col items-stretch gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setStep(3)}
                      className="tltl-btn-primary"
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      <span>Đọc lời thẻ số {currentResult?.stickNumber ?? "—"}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>

                    <button
                      type="button"
                      onClick={activateDraw}
                      disabled={isRequestingDraw || isShaking}
                      className="tltl-btn-secondary disabled:opacity-55 disabled:cursor-not-allowed"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>Rút lại</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p role="status" className="text-xs sm:text-sm font-medium text-muted">
                    {isShaking
                      ? "Hít thở chậm trong lúc lắc ống xăm…"
                      : isRequestingDraw
                        ? "Đang chờ máy chủ xác nhận thẻ. Bạn không cần lắc lại."
                        : "Chạm vào ống xăm hoặc nhấn nút để lắc quẻ"}
                  </p>

                  <div className="flex flex-col items-center gap-2.5">
                    <button
                      type="button"
                      onClick={activateDraw}
                      disabled={isRequestingDraw || isShaking}
                      className={`tltl-btn-primary min-w-52 disabled:opacity-55 disabled:cursor-not-allowed ${
                        isShaking ? "tltl-wait cursor-wait motion-safe:animate-pulse" : ""
                      }`}
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {isShaking
                          ? "Đang lắc ống xăm…"
                          : isRequestingDraw
                            ? "Đang chờ xác nhận…"
                            : "Lắc ống xăm"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowGuideModal(true)}
                      className="tltl-btn-ghost min-h-11"
                    >
                      <Info className="h-4 w-4" aria-hidden="true" />
                      <span>Xem hướng dẫn chiêm nghiệm</span>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 3 nguyên tắc chiêm nghiệm (không đánh số 01/02/03 ALL-CAPS) */}
            <div className="grid grid-cols-1 gap-4 border-t border-line pt-6 md:grid-cols-3">
              {XIN_XAM_STEP2_PRINCIPLES.map((item) => {
                const Icon = PRINCIPLE_ICON_MAP[item.iconKey];
                return (
                  <article key={item.id} className="xinxam-principle-card space-y-2">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-accent/10 text-accent">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <h2 className="font-display text-base font-semibold text-ink">
                        {item.title}
                      </h2>
                    </div>
                    <p className="text-xs sm:text-sm leading-relaxed text-muted">
                      {item.desc}
                    </p>
                  </article>
                );
              })}
            </div>

            <div className="flex flex-col gap-5 rounded-2xl border border-line bg-surface p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div className="flex items-start gap-3.5">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
                  <Scale className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="font-display text-base font-semibold text-ink">
                    Chiêm nghiệm văn hóa — Không mê tín dị đoan
                  </h3>
                  <p className="mt-1 max-w-xl text-xs sm:text-sm leading-relaxed text-muted">
                    Lời quẻ mang giá trị văn hóa để bạn tự lắng nghe và cân nhắc,
                    không phải dự báo chắc chắn tương lai.
                  </p>
                </div>
              </div>

              <div className="space-y-1.5 border-t border-line pt-3 text-xs text-muted sm:shrink-0 sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                  <span>Rút thẻ gốc miễn phí</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                  <span>Luận giải AI theo hạn mức</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                  <span>Không quảng cáo chen ngang</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            BƯỚC 3: KẾT QUẢ CHIÊM NGHIỆM & GÓC NHÌN AI
           ========================================================================= */}
        {step === 3 && currentResult && (
          <div className={`tltl-reading space-y-6 pb-10 ${isZenMode ? "xinxam-zen-container" : ""}`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3.5 text-xs text-muted">
              <nav aria-label="Đường dẫn" className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onBackToExperienceHome ?? returnToTopicSelection}
                  className="min-h-10 hover:text-accent cursor-pointer transition-colors"
                >
                  Trải nghiệm
                </button>
                <span aria-hidden="true">/</span>
                <button
                  type="button"
                  onClick={returnToTopicSelection}
                  className="min-h-10 hover:text-accent cursor-pointer transition-colors"
                >
                  Xin xăm ({selectedTopic})
                </button>
                <span aria-hidden="true">/</span>
                <span aria-current="page" className="font-semibold text-accent">
                  Thẻ số {currentResult.stickNumber}
                </span>
              </nav>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  aria-pressed={isZenMode}
                  onClick={() => setIsZenMode((prev) => !prev)}
                  className="tltl-btn-secondary min-h-10 px-3.5 text-xs"
                >
                  {isZenMode ? (
                    <>
                      <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Thoát tĩnh tâm</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                      <span>Chế độ tĩnh tâm</span>
                    </>
                  )}
                </button>

                {renderStepTrack(3)}
              </div>
            </div>

            <header className="max-w-3xl space-y-2">
              <h1
                ref={readingTitle}
                tabIndex={-1}
                className="xinxam-page-title font-display text-2xl sm:text-3xl lg:text-4xl font-semibold tracking-tight text-ink"
              >
                Thẻ xăm số {currentResult.stickNumber}
              </h1>
              <p className="text-sm sm:text-base text-muted">
                Chủ đề <strong className="text-accent">{currentResult.topic}</strong> · Vạn sự tùy duyên
              </p>

              {currentResult.reflectionQuestion?.trim() && (
                <details className="mt-2 max-w-2xl rounded-xl border border-line bg-surface px-4 text-left">
                  <summary className="cursor-pointer py-3 text-sm font-semibold text-ink">
                    Xem lại câu hỏi của bạn
                  </summary>
                  <p className="pb-4 whitespace-pre-wrap [overflow-wrap:anywhere] text-sm text-muted">
                    {currentResult.reflectionQuestion}
                  </p>
                </details>
              )}
            </header>

            <div
              className={`grid grid-cols-1 items-start lg:grid-cols-12 ${
                isZenMode ? "gap-10" : "gap-8"
              }`}
            >
              {/* Cột trái: Thẻ thơ sticky + Lưu & Sao chép */}
              <div className="space-y-3.5 lg:col-span-6 lg:sticky lg:top-24 self-start">
                <div className="xinxam-sacred-card">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3 text-xs text-muted">
                    <span className="font-semibold text-accent">Thẻ chiêm nghiệm</span>
                    <span>{currentResult.region}</span>
                  </div>

                  <h2 className="mt-4 mb-4 font-display text-xl sm:text-2xl font-semibold text-ink">
                    Lời thơ
                  </h2>

                  <div className="relative my-4 rounded-2xl border border-amber-900/15 bg-gradient-to-b from-amber-500/[0.08] via-amber-500/[0.02] to-amber-500/[0.06] px-3 py-5 dark:border-amber-400/20">
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden rounded-2xl">
                      <Flower2 className="h-44 w-44 text-accent opacity-[0.04] dark:opacity-[0.06]" aria-hidden="true" />
                    </div>
                    <div className="relative z-10 space-y-2 text-center font-serif text-base sm:text-lg font-medium leading-relaxed text-ink select-text">
                      <p className="m-0 [overflow-wrap:anywhere]">“{currentResult.poem.line1}</p>
                      <p className="m-0 [overflow-wrap:anywhere]">{currentResult.poem.line2}</p>
                      <p className="m-0 [overflow-wrap:anywhere]">{currentResult.poem.line3}</p>
                      <p className="m-0 [overflow-wrap:anywhere]">{currentResult.poem.line4}”</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-line pt-4 text-xs text-muted">
                    <span className="text-sm font-medium text-ink">{currentResult.topic}</span>

                    <div className="flex h-16 w-16 shrink-0 rotate-[-3deg] items-center justify-center rounded-2xl border-2 border-[#b82e2e]/40 bg-accent/5 p-1">
                      <div className="flex h-full w-full flex-col items-center justify-center rounded-xl border border-[#f3cca0]/60 bg-gradient-to-br from-[#9c1d25] via-[#85161d] to-[#6d0f14] font-serif text-[10px] font-bold leading-4 text-[#faebd7] select-none">
                        <span data-xam-seal="" className="text-center">
                          {currentResult.sealText}
                        </span>
                      </div>
                    </div>

                    <span className="font-serif text-sm text-muted">
                      Số {currentResult.stickNumber}
                    </span>
                  </div>
                </div>

                <p className="px-2 text-center text-xs italic text-muted">
                  Lời quẻ gợi mở suy ngẫm, không dự đoán tương lai.
                </p>

                {isCardSaved ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-800 dark:text-emerald-300">
                    <span className="inline-flex items-center gap-2 font-semibold">
                      <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Đã lưu vào Góc của tôi</span>
                    </span>
                    {onGoToDiary && (
                      <button
                        type="button"
                        onClick={onGoToDiary}
                        className="inline-flex min-h-9 items-center font-semibold underline underline-offset-2 cursor-pointer"
                      >
                        Xem ngay →
                      </button>
                    )}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleSaveResult}
                    disabled={saving}
                    aria-busy={saving}
                    className="tltl-btn-primary w-full disabled:opacity-55 disabled:cursor-not-allowed"
                  >
                    <Bookmark className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {saving
                        ? "Đang lưu…"
                        : isLoggedIn
                          ? "Lưu vào Góc của tôi"
                          : "Đăng nhập để lưu"}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => void handleCopySlip()}
                  className="tltl-btn-secondary w-full"
                >
                  {copyState === "copied" ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-700 dark:text-emerald-300" aria-hidden="true" />
                      <span>Đã chép lời quẻ</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      <span>Chép lời quẻ</span>
                    </>
                  )}
                </button>
                {copyState === "error" && (
                  <p role="status" className="text-center text-xs text-danger">
                    Chưa sao chép được. Bạn có thể bôi đen lời thơ để chép thủ công.
                  </p>
                )}
              </div>

              {/* Cột phải: Nội dung chiêm nghiệm + AI + Nguồn tham khảo */}
              <div className="min-w-0 space-y-6 text-ink [overflow-wrap:anywhere] lg:col-span-6">
                <section aria-labelledby="xam-reflection-title" className="space-y-4">
                  <h2
                    id="xam-reflection-title"
                    className="font-display text-xl sm:text-2xl font-semibold text-ink"
                  >
                    Một điều để ngẫm
                  </h2>

                  {!isDuplicatePoem && currentResult.quote && (
                    <blockquote className="rounded-r-2xl border-l-3 border-accent bg-accent-soft/30 py-3 pl-4 font-serif text-base sm:text-lg italic leading-relaxed text-ink">
                      “{currentResult.quote}”
                    </blockquote>
                  )}

                  <div className="space-y-3 text-base leading-relaxed text-ink">
                    {currentResult.reflectionParagraphs.map((paragraph, index) => (
                      <p key={index}>{paragraph}</p>
                    ))}
                  </div>
                </section>

                {currentResult.tips.length > 0 && (
                  <section className="space-y-3.5">
                    <h3 className="font-display text-lg sm:text-xl font-semibold text-ink">
                      Gợi ý và lưu ý
                    </h3>

                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      {currentResult.tips.map((tip, index) => (
                        <div
                          key={index}
                          className={
                            tip.title === "Gợi ý do AI tạo"
                              ? "space-y-2 rounded-2xl border border-accent/30 bg-accent/5 p-5 sm:col-span-2"
                              : "space-y-2 rounded-xl border border-line bg-surface p-4"
                          }
                        >
                          <h4 className="text-sm font-semibold text-ink">{tip.title}</h4>
                          <p className="whitespace-pre-line text-sm sm:text-[15px] leading-relaxed text-ink">
                            {tip.desc}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Góc nhìn từ AI: hiện thật cho thành viên, hoặc thẻ mời đăng nhập cho khách */}
                {currentDrawId &&
                !currentResult.aiExplanation?.content?.trim() &&
                canReadDraw(
                  import.meta.env.PROD,
                  isLoggedIn,
                  currentDrawId,
                  import.meta.env.VITE_READING_AI_ENABLED === "true",
                ) &&
                isSessionCurrent(readingSession) ? (
                  <XamReading
                    key={currentDrawId}
                    generation={readingSession}
                    drawId={currentDrawId}
                    topic={currentResult.topic}
                    question={currentResult.reflectionQuestion}
                    onGoToMembership={onGoToMembership}
                  />
                ) : (
                  !isLoggedIn &&
                  aiBuildEnabled && (
                    <section className="xinxam-ai-invite-card space-y-3">
                      <div className="flex items-start gap-3">
                        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/12 text-accent">
                          <Sparkles className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div>
                          <h3 className="font-display text-lg font-semibold text-ink">
                            Góc nhìn từ AI
                          </h3>
                          <p className="mt-1 text-sm leading-relaxed text-muted">
                            Đăng nhập để lưu lại thẻ xăm này và mở khóa lời luận
                            giải cá nhân hóa theo câu hỏi của bạn (1 lượt miễn
                            phí mỗi ngày · Hội viên Tâm An 10 lượt/ngày).
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (onSaveToAccount) {
                            void handleSaveResult();
                          } else {
                            onGoToLogin?.();
                          }
                        }}
                        className="tltl-btn-primary"
                      >
                        <span>Đăng nhập để mở luận giải AI</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </section>
                  )
                )}

                {currentResult.metadata?.sources?.length > 0 && (
                  <details className="rounded-xl border border-line bg-surface px-4">
                    <summary className="cursor-pointer py-3 text-sm font-semibold text-ink">
                      Nguồn tham chiếu của thẻ xăm
                    </summary>
                    <ul className="space-y-2 pb-4 text-xs leading-relaxed text-muted">
                      {currentResult.metadata.sources.map((src) => (
                        <li key={src.id}>
                          <span className="font-medium text-ink">{src.title}</span>
                          {src.locator ? ` · ${src.locator}` : ""}
                          {src.url && (
                            <>
                              {" "}
                              <a
                                href={src.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-semibold text-accent underline"
                              >
                                <span>Xem nguồn</span>
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            </>
                          )}
                        </li>
                      ))}
                    </ul>
                  </details>
                )}

                <div className="space-y-3 border-t border-line pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      returnToTopicSelection();
                      window.scrollTo({
                        top: 0,
                        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
                          ? "instant"
                          : "smooth",
                      });
                    }}
                    className="tltl-btn-secondary w-full"
                  >
                    <RotateCcw className="h-4 w-4" aria-hidden="true" />
                    <span>Chọn lại chủ đề</span>
                  </button>

                  {onGoToXinKeo && (
                    <button
                      type="button"
                      onClick={() => onGoToXinKeo(realDrawUuid)}
                      className="xinxam-keo-bridge"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-accent/20 bg-accent/10 text-accent">
                          <Compass className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="font-display text-sm font-semibold text-accent">
                            Nối quẻ với Xin keo
                          </div>
                          <div className="text-xs text-muted">
                            {realDrawUuid
                              ? "Tiếp tục chiêm nghiệm dựa trên thẻ xăm này"
                              : "Mở Xin keo âm dương (đăng nhập để gắn thẻ xăm)"}
                          </div>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                    </button>
                  )}

                  {onGoToExplore && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={onGoToExplore}
                        className="tltl-btn-ghost"
                      >
                        <span>Khám phá thêm nét đẹp văn hóa</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <footer className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 text-xs leading-relaxed text-muted">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
              <span>
                Thông tin dùng để tham khảo và chiêm nghiệm văn hóa dân gian,
                nuôi dưỡng tâm an; không mang tính dự báo tương lai hay quyết
                định thay bạn.
              </span>
            </footer>
          </div>
        )}

        {/* MODAL HƯỚNG DẪN RÚT THẺ */}
        {showGuideModal && (
          <AppDialog
            labelledBy="xin-xam-guide-dialog-title"
            onClose={() => setShowGuideModal(false)}
          >
            <div className="mb-5 flex items-start justify-between gap-3 border-b border-line pb-4">
              <h2
                id="xin-xam-guide-dialog-title"
                className="font-display text-xl font-semibold text-ink"
              >
                Hướng dẫn rút thẻ
              </h2>

              <button
                type="button"
                autoFocus
                aria-label="Đóng hướng dẫn rút thẻ"
                onClick={() => setShowGuideModal(false)}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-muted transition-colors hover:bg-surface-soft hover:text-ink cursor-pointer"
              >
                <span aria-hidden="true">✕</span>
              </button>
            </div>

            <ol className="list-decimal space-y-4 pl-5 text-sm leading-relaxed text-ink">
              <li>
                <strong>Dừng lại một chút.</strong> Thả lỏng và nghĩ về điều bạn
                muốn chiêm nghiệm.
              </li>
              <li>
                <strong>Rút một thẻ.</strong> Bấm “Lắc ống xăm” để bắt đầu tương
                tác.
              </li>
              <li>
                <strong>Đọc và chọn điều phù hợp.</strong> Xem lời gợi mở, rồi
                cân nhắc trên hoàn cảnh thực tế. Nội dung không dự đoán tương lai
                hay quyết định thay bạn.
              </li>
            </ol>

            <p className="mt-5 rounded-xl bg-surface-soft p-4 text-sm leading-relaxed text-muted">
              Số thẻ có thể thay đổi theo thư viện nội dung đã được duyệt.
            </p>

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="tltl-btn-primary mt-6 w-full"
            >
              Tôi đã hiểu
            </button>
          </AppDialog>
        )}
      </main>
    </div>
  );
};

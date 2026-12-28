import "../styles/XamMotion.css";
import { XamTube } from "../components/XamTube";
import React, { useState, useEffect, useRef } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Briefcase,
  Sparkles,
  Home,
  Compass,
  CheckCircle2,
  Check,
  RotateCcw,
  Flower2,
  Info,
  Scale,
  Share2,
  Bookmark,
  ExternalLink,
  ShieldCheck,
  Waves,
  Sun,
  Flame,
  ChevronDown,
  Maximize2,
  Minimize2,
} from "lucide-react";
import { Button } from "../components/ui/button";
import { Badge } from "../components/ui/badge";
import { Card } from "../components/ui/card";
import { AppDialog } from "../components/AppDialog";
import {
  TopicType,
  XinXamResult,
} from "../data/xinXamData";
import {
  drawXinXam,
  loadXinXamAvailability,
  loadXinXamOptions,
  type XinXamAvailability,
} from "../data/reflectionService";
import { XamReading } from "../components/XamReading";
import { canReadDraw } from "../lib/xamReading";
import { ApiError, getSessionGeneration, isSessionCurrent } from "../lib/api";
import { isPublishableXamCard, normalizeXamPoemLines } from "../../../shared/xin-xam-publication.mjs";

export type XinXamDrawResult = XinXamResult & {
  drawId: string;
};

function cleanXinXamInterpretationText(value: string) {
  return value
    .replace(
      /Kết quả xin xăm chỉ định\s*['"“”]?(?:YES|NO|UNCLEAR)['"“”]?\s*với chủ đề\s*([^,.;]+),\s*cho thấy tín hiệu thuận lợi về mặt\s*([^.!?]+)[.!?]?/gi,
      "Với chủ đề $1, quẻ gợi mở $2.",
    )
    .replace(/(?:kết quả\s+)?xin xăm chỉ định\s*['"“”]?(?:YES|NO|UNCLEAR)['"“”]?/gi, "Kết quả quẻ")
    .replace(/\b(?:YES|NO|UNCLEAR)\b/gi, "")
    .replace(/\s+([,.;!?])/g, "$1")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

interface XinXamScreenProps {
  onBackToExperienceHome?: () => void;
  onGoToArticle?: (articleId: string) => void;
  onSaveToAccount?: (result: XinXamDrawResult) => boolean | Promise<boolean>;
  onGoToLogin?: () => void;
  onGoToExplore?: () => void;
  onGoToWish?: () => void;
  onGoToXinKeo?: (drawId: string) => void;
  isLoggedIn?: boolean;
  savedXamList?: {
    drawId?: string;
  }[];
}

export const XinXamScreen: React.FC<XinXamScreenProps> = ({
  onBackToExperienceHome,
  onGoToArticle,
  onSaveToAccount,
  onGoToLogin,
  onGoToExplore,
  onGoToWish,
  onGoToXinKeo,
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

  const [availability, setAvailability] =
    useState<XinXamAvailability | null>(null);

  const [availabilityLoading, setAvailabilityLoading] =
    useState(true);

  const [availabilityError, setAvailabilityError] =
    useState("");

  const [availabilityAttempt, setAvailabilityAttempt] =
    useState(0);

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
        setSelectedTopic((current) => topics.includes(current) ? current : topics[0] || "");
        setSelectedRegion((current) => regions.includes(current)
          ? current
          : regions.includes(defaultRegion) ? defaultRegion : regions[0]);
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
    void loadXinXamAvailability(
      selectedRegion,
      selectedTopic,
      { signal: controller.signal },
    )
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
  }, [
    selectedRegion,
    selectedTopic,
    availabilityAttempt,
  ]);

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

  // Step 2 Interactive States
  const [drawPhase, setDrawPhase] = useState<"idle" | "shaking" | "dropped">("idle");
  const [isShaking, setIsShaking] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Step 3 State
  const [isActionDone, setIsActionDone] = useState(false);
  const [readingSession, setReadingSession] = useState(-1);
  const [currentDrawId, setCurrentDrawId] =
    useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const saveOwner = useRef<symbol | null>(null);
  useEffect(() => {
    setSaving(false);
    setSaveError("");
    return () => { saveOwner.current = null; };
  }, [currentDrawId, isLoggedIn]);
  const [saveError, setSaveError] = useState("");
  const [drawNotice, setDrawNotice] = useState("");

  const drawTimerRef = useRef<
    ReturnType<typeof setTimeout> | null
  >(null);
  const requestLockRef = useRef(false);

  const [isRequestingDraw, setIsRequestingDraw] =
    useState(false);

  const drawRequestVersionRef = useRef(0);

  const drawRequestControllerRef =
    useRef<AbortController | null>(null);

  const drawRequestTimeoutRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);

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
      osc.frequency.exponentialRampToValueAtTime(pitch * ratio * .93, at + .04);
      gain.gain.setValueAtTime(.0001, at);
      gain.gain.linearRampToValueAtTime(level / ratio, at + .002);
      gain.gain.exponentialRampToValueAtTime(.0001, at + .085 / ratio);
      osc.connect(gain).connect(ctx.destination);
      osc.start(at);
      osc.stop(at + .09);
    }
  };

  const playBambooRattle = (reduced: boolean) => {
    silence();
    if (!soundOn || !window.AudioContext) return;
    try {
      const ctx = new AudioContext();
      audio.current = ctx;
      if (ctx.state === "suspended") void ctx.resume().catch(() => {});
      const start = ctx.currentTime;
      for (let i = 0; i < (reduced ? 1 : 6); i++) {
        const at = start + (reduced ? .01 : .164 + i * .25);
        strike(ctx, at, 680 + (i * 71) % 220, .064);
        strike(ctx, at + .019, 1030 - i * 31, .041);
        strike(ctx, at + .042, 492 + i * 23, .036);
      }
    } catch { silence(); }
  };

  const playStickRisenSound = () => {
    const ctx = audio.current;
    if (!ctx) return;
    try {
      if (ctx.state !== "running") return silence();
      strike(ctx, ctx.currentTime, 725, .06);
      strike(ctx, ctx.currentTime + .075, 1180, .05);
      window.setTimeout(() => { if (audio.current === ctx) silence(); }, 230);
    } catch { silence(); }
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
    setIsActionDone(false);
    setSaveError("");
    setDrawNotice("");
  };

  // Đổi vùng/chủ đề: hủy lượt cũ và xóa kết quả cũ.
  useEffect(() => {
    if (lastSelectedTopicRef.current === selectedTopic) return;
    lastSelectedTopicRef.current = selectedTopic;
    cancelDrawRequest();

    setCurrentResult(null);
    setCurrentDrawId(null);
    setIsRequestingDraw(false);
    setIsShaking(false);
    setDrawPhase("idle");
    setIsActionDone(false);
    setSaveError("");
    setDrawNotice("");
  }, [selectedTopic]);

  // Rời bước rút: không nhận thêm phản hồi của lượt đang chạy.
  // Giữ currentResult để bước 3 vẫn đọc được kết quả đã nhận.
  useEffect(() => {
    if (step !== 2) {
      cancelDrawRequest();

      setIsRequestingDraw(false);
      silence();
      setIsShaking(false);
      setDrawPhase("idle");
    }
  }, [step]);

  // Rời màn hình: dọn request và timer.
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

    if (
      requestLockRef.current ||
      drawTimerRef.current !== null ||
      isShaking
    ) {
      return;
    }

    requestLockRef.current = true;

    const version = ++drawRequestVersionRef.current;
    const controller = new AbortController();

    drawRequestControllerRef.current = controller;

    let timedOut = false;

    // BẮT ĐẦU LẮC LIỀN NGAY TỨC THÌ KHI TƯƠNG TÁC
    setIsRequestingDraw(true);
    setCurrentResult(null);
    setCurrentDrawId(null);
    setIsShaking(true);
    setIsActionDone(false);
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
          : error instanceof ApiError &&
              error.status === 404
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
      setDrawNotice(
        "Yêu cầu đã hết thời gian chờ. Hãy thử lại.",
      );

      setIsRequestingDraw(false);
      requestLockRef.current = false;
      return;
    }

    const poemLines = normalizeXamPoemLines(remote?.poem || "");

    const publishable = remote && isPublishableXamCard({
      active: remote.active,
      verified: remote.verified,
      editorial_status: remote.editorialStatus,
      editorial_metadata: remote.editorialMetadata,
      xam_type: remote.xamType,
      source: remote.source,
      poem: poemLines,
      interpretations: [
        remote.meaning,
        remote.advice,
      ],
    });

    if (!publishable || !remote.originalContent || !remote.interpretation) {
      silence();
      setIsShaking(false);
      setDrawPhase("idle");
      setDrawNotice(
        "Lượt xin xăm chưa thể hoàn tất. Bạn hãy thử lại sau.",
      );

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

      title:
        `Thẻ xin xăm ${remote.stickNumber} — ${remote.classification}`,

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

      reflectionParagraphs: [
        remote.originalContent.meaning,
      ],

      tips: [
        ...(remote.proverb
          ? [
              {
                title: "Thành ngữ hoặc tục ngữ đi cùng thẻ",
                desc:
                  `“${remote.proverb.content}” — ` +
                  remote.proverb.meaning,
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
    setIsActionDone(false);
    setIsShaking(false);
    setDrawPhase("dropped");
    setCurrentResult(chosen);
    setReadingSession(drawSession);
    setCurrentDrawId(nextDrawId);
    requestLockRef.current = false;


    playStickRisenSound();

    setDrawNotice(
      isLoggedIn
        ? ""
        : "Kết quả chưa được lưu vào tài khoản.",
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
    if (!requestLockRef.current && !isShaking && drawTimerRef.current === null)
      void handleStartDraw();
  };

  const openTube = () => {
    if (requestLockRef.current || isRequestingDraw) return;
    if (drawPhase === "dropped" && currentResult) setStep(3);
    else activateDraw();
  };

  const isCardSaved =
    isLoggedIn &&
    currentDrawId !== null &&
    (savedXamList ?? []).some(
      (item) => item.drawId === currentDrawId
    );

  const handleSaveResult = async () => {
    if (isCardSaved || saveOwner.current) return;

    setSaveError("");

    if (!currentDrawId || !currentResult) {
      setSaveError(
        "Bạn hãy hoàn tất một lượt rút trước khi lưu."
      );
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
      if (saveOwner.current === owner && isLoggedIn && !ok)
        setSaveError("Chưa lưu được quẻ. Bạn hãy thử lại.");
    } catch {
      if (saveOwner.current === owner) setSaveError("Chưa lưu được quẻ. Bạn hãy thử lại.");
    } finally {
      if (saveOwner.current === owner) {
        saveOwner.current = null;
        setSaving(false);
      }
    }
  };

  const poemJoined = currentResult?.poem
    ? [currentResult.poem.line1, currentResult.poem.line2, currentResult.poem.line3, currentResult.poem.line4]
        .join(" ")
        .replace(/\s+/g, " ")
        .trim()
        .toLowerCase()
    : "";
  const quoteClean = (currentResult?.quote || "").replace(/\s+/g, " ").trim().toLowerCase();
  const isDuplicatePoem = Boolean(
    poemJoined &&
      quoteClean &&
      (quoteClean === poemJoined || poemJoined.includes(quoteClean) || quoteClean.includes(poemJoined))
  );

  return (
    <div className={`screen-shell ${isZenMode ? "xinxam-zen-active" : ""}`}>
      <main className={`page-container ${isZenMode ? "max-w-6xl" : "max-w-5xl"} transition-all duration-300`}>
        {isRequestingDraw && (
          <p
            role="status"
            className="mb-5 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-muted"
          >
            Đang chuẩn bị trải nghiệm…
          </p>
        )}
        {step === 1 && availabilityError && (
          <p role="alert" className="mb-5 text-sm leading-relaxed text-danger">
            {availabilityError}
            <button
              type="button"
              className="ml-2 font-semibold underline underline-offset-2"
              onClick={() => selectedRegion && selectedTopic ? setAvailabilityAttempt(n=>n+1) : retryCatalog(n=>n+1)}
            >
              Thử lại
            </button>
            
          </p>
        )}
        {saveError && (
          <p
            role="alert"
            className="mb-5 rounded-panel border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger leading-relaxed"
          >
            {saveError}
          </p>
        )}
        {drawNotice && (
          <p
            role="status"
            className="mb-5 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-muted leading-relaxed"
          >
            {drawNotice}
          </p>
        )}
        {/* BƯỚC 1: KHỞI TÂM NGUYỆN */}
        {step === 1 && (
          <div className="min-h-[58vh] flex flex-col justify-between">
            <div>
              {/* Top Breadcrumb & Step Badge */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-5 text-xs text-muted">
                <div className="flex items-center gap-2">
                  <span
                    onClick={onBackToExperienceHome}
                    className="hover:text-accent cursor-pointer transition-colors"
                  >
                    Trải nghiệm
                  </span>
                  <span>/</span>
                  <span className="text-accent font-semibold">Xin xăm văn hóa</span>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {onGoToWish && (
                    <button
                      onClick={onGoToWish}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface border border-line text-xs font-medium text-accent hover:bg-surface transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Gửi gắm điều ước</span>
                    </button>
                  )}
                  <div className="flex items-center gap-1.5 uppercase font-semibold text-xs text-muted">
                    <span className="w-2 h-2 rounded-full bg-action inline-block"></span>
                    <span>BƯỚC 1 / 3 • KHỞI TÂM NGUYỆN</span>
                  </div>
                </div>
              </div>

              {/* Heading & Subtitle */}
              <div className="mb-6 text-left">
                <h1 ref={stepHeading} tabIndex={-1} className="font-display font-bold text-ink text-[clamp(1.75rem,4vw,2.75rem)] leading-tight mb-2">
                  Bạn đang băn khoăn điều gì?
                </h1>
                <p className="text-sm sm:text-base text-muted leading-relaxed max-w-2xl m-0">
                  Lắng lòng và chọn một chủ đề. Bạn có thể viết thêm câu hỏi để lời luận giải sát với điều mình quan tâm.
                </p>
              </div>

              {/* Chọn chủ đề bạn đang lắng đọng */}
              <fieldset className="min-w-0 mb-6">
                <legend className="mb-3.5 text-xs font-semibold uppercase tracking-wider text-accent flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5" />
                  <span>Chọn chủ đề</span>
                </legend>

                {availabilityLoading && !topicOptions.length && <p role="status" className="py-3 text-sm text-muted">Đang tải chủ đề…</p>}
                <div className="grid grid-cols-2 min-[880px]:grid-cols-4 gap-2 sm:gap-3">
                  {topicOptions.map((topic) => {
                    const isSelected = selectedTopic === topic;
                    return (
                      <label
                        key={topic}
                        className={`relative flex min-w-0 cursor-pointer justify-center rounded-2xl border px-2 py-4 transition-colors focus-within:ring-2 focus-within:ring-accent focus-within:ring-offset-2 ${
                          isSelected
                            ? "border-accent bg-accent/10 text-accent shadow-sm"
                            : "border-line bg-surface hover:border-accent/60 text-ink"
                        }`}
                      >
                        <span className="flex flex-col items-center gap-2 text-center">
                          <span className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 ${
                            isSelected
                              ? "bg-accent/15 text-accent"
                              : "bg-surface-soft text-muted"
                          }`}>
                            {topic === "Học tập" ? (
                              <BookOpen className="w-5 h-5" />
                            ) : topic === "Công việc" ? (
                              <Briefcase className="w-5 h-5" />
                            ) : topic === "Gia đình" ? (
                              <Home className="w-5 h-5" />
                            ) : (
                              <Flower2 className="w-5 h-5" />
                            )}
                          </span>
                          <span className="font-display text-base font-bold leading-5 [overflow-wrap:anywhere]">{topic}</span>
                        </span>

                        <input
                          type="radio"
                          name="xam-topic"
                          value={topic}
                          checked={isSelected}
                          onChange={() => setSelectedTopic(topic)}
                          className="absolute right-2 top-2 h-4 w-4 accent-accent"
                        />
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <div className="mb-6 space-y-2">
                <label htmlFor="xin-xam-reflection-question" className="block text-xs font-bold uppercase tracking-wider text-accent">
                  Câu hỏi của bạn <span className="font-normal normal-case tracking-normal text-muted">(không bắt buộc)</span>
                </label>
                <textarea
                  id="xin-xam-reflection-question" aria-describedby="xam-privacy"
                  rows={3}
                  maxLength={2000}
                  value={reflectionQuestion}
                  onChange={(event) => setReflectionQuestion(event.target.value)}
                  placeholder="Ví dụ, mình nên cân nhắc điều gì trước khi quyết định?"
                  className="w-full rounded-xl border border-line bg-surface p-4 text-base text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                />
                <div className="flex flex-wrap justify-between gap-2 text-xs text-muted">
                  <p id="xam-privacy">Câu hỏi được gửi đến máy chủ để tạo luận giải. Vui lòng bỏ qua thông tin nhạy cảm.</p>
                  <span className="tabular-nums">{reflectionQuestion.length}/2000</span>
                </div>
              </div>

              <Card className="rounded-2xl border border-line bg-surface p-4 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Flower2 className="w-6 h-6 text-accent shrink-0" aria-hidden="true" />
                  <div>
                    <div className="font-display text-lg font-bold text-accent">{selectedTopic || "Chọn chủ đề"}</div>
                    <p className="text-sm text-muted">Hít thở chậm trước khi rút thẻ.</p>
                  </div>
                </div>
                <div className="flex flex-col-reverse sm:flex-row items-center gap-3 w-full lg:w-auto">
                  {onBackToExperienceHome && (
                    <button
                      type="button"
                      onClick={onBackToExperienceHome}
                      className="w-full sm:w-auto h-12 px-5 rounded-full border border-line/80 bg-surface hover:bg-surface-soft text-ink/80 text-sm font-medium inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap shadow-2xs"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      <span>Quay lại</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={!canContinueDraw}
                    onClick={() => {
                      if (!canContinueDraw) return;
                      setStep(2);
                      window.scrollTo({ top: 0, behavior: "auto" });
                    }}
                    className={`w-full sm:w-auto h-12 px-6 rounded-full text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap shadow-sm ${
                      canContinueDraw
                        ? "bg-action text-white hover:bg-action-hover hover:shadow-md"
                        : "bg-surface-soft text-muted border border-line cursor-not-allowed opacity-60"
                    }`}
                  >
                    <span>Tiếp tục rút thẻ</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </Card>

              {availabilityLoading && selectedTopic && <p role="status" className="mt-3 text-sm text-muted">Đang kiểm tra thẻ xăm…</p>}
              {!availabilityLoading &&
                !availabilityError &&
                availabilityMatchesSelection &&
                !canContinueDraw && (
                  <p role="status" className="mb-5 text-sm text-muted">
                    Chủ đề này hiện chưa mở được. Hãy chọn một chủ đề khác để tiếp tục.
                    
                  </p>
                )}
            </div>

            {/* Editorial Principle Disclaimer */}
            <div className="p-4 rounded-xl bg-surface/70 border border-line flex items-center gap-3 text-xs text-muted leading-relaxed mb-6">
              <ShieldCheck className="w-4 h-4 text-accent flex-shrink-0" />
              <span>
                <strong>Lời nhắc:</strong> Lời quẻ là gợi ý văn hóa để suy ngẫm, không dự báo tương lai hoặc thay thế quyết định cá nhân.
              </span>
            </div>
          </div>
        )}

        {/* =========================================================================
            BƯỚC 2: LẮNG ĐỘNG RÚT THẺ (IMAGE 2)
           ========================================================================= */}
        {step === 2 && (
          <div>
            {/* Top Navigation & Step Indicator */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6 text-xs text-muted">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onBackToExperienceHome ?? returnToTopicSelection}
                  className="min-h-11 hover:text-accent cursor-pointer transition-colors"
                >
                  Trải nghiệm
                </button>
                <span>/</span>
                <span className="text-muted/80">Xin xăm văn hóa</span>
                <span>/</span>
                <span className="text-accent font-semibold">Rút thẻ</span>
              </div>

              <div className="flex items-center gap-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface border border-line text-xs font-semibold uppercase tracking-wider text-muted shadow-2xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-accent inline-block" />
                  <span>Bước 2 / 3 • Rút thẻ</span>
                </div>
              </div>
            </div>

            {/* Centered Sacred Heading with Active Context Capsule */}
            <div className="text-center max-w-xl mx-auto mb-6">
              {/* Active Topic Capsule Badge */}
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-surface/90 border border-line/80 shadow-2xs text-xs text-muted mb-3 hover:border-accent/40 transition-all">
                <Flower2 className="w-3.5 h-3.5 text-accent shrink-0" />
                <span>
                  Tâm nguyện: <strong className="text-ink font-semibold">{selectedTopic}</strong>
                </span>
                <span className="text-line-strong">•</span>
                <button
                  type="button"
                  onClick={returnToTopicSelection}
                  className="text-accent hover:underline font-semibold cursor-pointer inline-flex items-center gap-1 transition-colors"
                  title="Chọn lại chủ đề tâm nguyện khác"
                >
                  <span>Đổi</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              <h1 ref={stepHeading} tabIndex={-1} className="page-title mb-2 text-2xl sm:text-3xl text-ink font-display">
                Lắng lòng và rút một thẻ xăm
              </h1>
              <p className="text-xs sm:text-sm text-muted leading-relaxed max-w-md mx-auto">
                Giữ hơi thở chậm rãi, tĩnh tâm trong một khoảnh khắc ngắn để đón nhận thông điệp phù hợp hôm nay.
              </p>
              <button type="button" aria-pressed={soundOn} aria-label="Âm thanh thẻ tre"
                className="mt-2 min-h-11 rounded-full border border-line bg-surface px-4 text-sm text-ink hover:border-accent"
                onClick={() => {
                  if (soundOn) silence();
                  setSoundOn(!soundOn);
                }}>
                Âm thanh thẻ tre · {soundOn ? "Bật" : "Tắt"}
              </button>
            </div>

            {/* Center Altar: Sacred Space with Focused Vertical Footprint */}
            <div className="max-w-xl mx-auto py-1 sm:py-2 text-center relative mb-8">
              {/* Concentric Circle Aura Motif */}
              <div className="relative w-full max-w-64 h-64 sm:max-w-72 sm:h-72 mx-auto mb-3 flex items-center justify-center">
                {/* Golden/Warm Ambient Aura */}
                <div
                  className={`tltl-halo absolute inset-0 rounded-full transition-all duration-700 pointer-events-none blur-2xl ${
                    drawPhase === "dropped"
                      ? "bg-gradient-to-b from-amber-400/25 via-amber-500/15 to-transparent scale-110"
                      : isShaking
                      ? "bg-gradient-to-b from-amber-500/20 via-amber-500/10 to-transparent animate-pulse"
                      : "bg-gradient-to-b from-amber-500/10 via-amber-500/5 to-transparent"
                  }`}
                />
                <div className="absolute inset-3 rounded-full border border-line/50" />
                <div className="absolute inset-8 rounded-full border border-dashed border-line/40" />

                {/* Khu vực Bó Xăm & Thẻ Tre Rơi */}
                <div className="relative flex flex-col items-center justify-center z-10 w-full">
                  {/* Ống xăm thuần Việt & Bó xăm 13 que đầy đặn */}
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label={drawPhase === "dropped" ? `Mở thẻ số ${currentResult?.stickNumber}` : "Lắc ống xăm"}
                    aria-disabled={isShaking || isRequestingDraw}
                    onClick={openTube}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        if (!event.repeat) openTube();
                      }
                    }}
                    className={`tltl-tube relative flex flex-col items-center select-none touch-manipulation rounded-3xl focus-visible:outline-2 focus-visible:outline-accent ${
                      isShaking
                        ? "tltl-rock cursor-wait"
                        : isRequestingDraw ? "cursor-wait"
                        : "hover:scale-105 active:scale-95 transition-transform duration-300 cursor-pointer"
                    }`}
                    title={
                      isShaking
                        ? "Đang lắc ống xăm…"
                        : isRequestingDraw ? "Đang chờ xác nhận thẻ…"
                        : drawPhase === "dropped"
                        ? `Mở thẻ số ${currentResult?.stickNumber ?? "—"}`
                        : "Chạm để lắc ống xăm"
                    }
                  >
                    <XamTube shaking={isShaking} result={drawPhase === "dropped" ? currentResult?.stickNumber : undefined} />
                  </div>
                </div>
              </div>

              {/* Status Indicator & Action Section */}
              <p role="status" className="sr-only">
                {drawPhase === "dropped" && currentResult ? `Đã rút thẻ xăm số ${currentResult.stickNumber}.` : ""}
              </p>
              <div className="space-y-3 mb-2">
                {drawPhase === "dropped" ? (
                  <div key="receipt" className="tltl-receipt space-y-3">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-accent/10 border border-accent/20 text-accent text-xs font-semibold uppercase tracking-wider">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Đã rút thẻ</span>
                      </div>
                      <h3 className="font-display font-bold text-xl sm:text-2xl text-ink">
                        Thẻ xăm số {currentResult?.stickNumber ?? "—"}
                      </h3>
                      <p className="text-xs sm:text-sm text-muted max-w-md mx-auto leading-relaxed">
                        Chạm vào thẻ hoặc nhấn nút bên dưới để đọc lời quẻ.
                      </p>
                    </div>

                    <div className="flex flex-col items-center gap-2.5 w-full max-w-sm mx-auto pt-1">
                      <button
                        type="button"
                        onClick={() => setStep(3)}
                        className="w-full h-12 sm:h-13 px-6 rounded-full bg-action hover:bg-action-hover text-white font-semibold shadow-md hover:shadow-lg transition-all duration-300 inline-flex items-center justify-center gap-2.5 text-sm sm:text-base cursor-pointer hover:-translate-y-0.5 active:scale-95"
                      >
                        <Sparkles className="w-4 h-4 text-amber-200 shrink-0" />
                        <span>Đọc lời thẻ số {currentResult?.stickNumber ?? "—"}</span>
                        <ArrowRight className="w-4 h-4 shrink-0" />
                      </button>

                      <button
                        type="button"
                        onClick={activateDraw}
                        disabled={isRequestingDraw || isShaking}
                        className="inline-flex items-center gap-1.5 px-4 min-h-11 rounded-full border border-line bg-surface hover:bg-surface-soft text-sm text-muted hover:text-ink font-medium transition-all cursor-pointer shadow-2xs"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Rút lại</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p role="status" className="text-xs sm:text-sm text-muted font-medium">
                      {isShaking
                        ? "Hít thở chậm trong lúc lắc ống xăm…"
                        : isRequestingDraw ? "Đang chờ máy chủ xác nhận thẻ. Bạn không cần lắc lại."
                        : "Chạm vào ống xăm hoặc nhấn nút để lắc quẻ"}
                    </p>

                    <div className="flex flex-col items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={activateDraw}
                        disabled={isRequestingDraw || isShaking}
                        className={`w-full sm:w-auto h-12 sm:h-13 px-8 rounded-full text-sm sm:text-base font-semibold inline-flex items-center justify-center gap-2.5 transition-all duration-300 shadow-md cursor-pointer select-none active:scale-95 ${
                          isShaking
                            ? "tltl-wait bg-action text-white cursor-wait motion-safe:animate-pulse"
                            : "bg-action hover:bg-action-hover text-white hover:shadow-lg hover:-translate-y-0.5"
                        }`}
                      >
                        <Sparkles className="w-4 h-4 text-amber-200 shrink-0" />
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
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-surface/80 hover:bg-surface border border-line/80 text-xs text-muted hover:text-accent hover:border-accent/40 transition-all cursor-pointer shadow-2xs"
                      >
                        <Info className="w-3.5 h-3.5 text-accent" />
                        <span>Xem hướng dẫn chiêm nghiệm</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 3 Cultural Guidance Cards (Sophisticated Card Grid) */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-6 border-t border-line/60 mb-8">
              <div className="p-4 sm:p-5 rounded-2xl bg-surface/70 border border-line/70 text-left space-y-2 hover:bg-surface transition-all shadow-2xs hover:shadow-xs">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-accent/10 flex items-center justify-center text-accent shrink-0">
                    <Flame className="w-3.5 h-3.5 text-accent" />
                  </div>
                  <span className="text-xs font-bold uppercase tracking-wider text-accent font-display">
                    01 • Tâm thành ý tịnh
                  </span>
                </div>
                <p className="text-xs text-muted leading-relaxed">
                  Trước khi rút thẻ, buông xả toan tính được mất. Giữ lòng thanh thản để đón nhận lời khuyên với tâm thế sáng tỏ.
                </p>
              </div>

              <div className="p-4 sm:p-5 rounded-2xl bg-surface/70 border border-line/70 text-left space-y-2 hover:bg-surface transition-all shadow-2xs hover:shadow-xs">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-accent/10 flex items-center justify-center text-accent shrink-0">
                    <Compass className="w-3.5 h-3.5 text-accent" />
                  </div>
                  <span className="text-xs font-bold uppercase tracking-wider text-accent font-display">
                    02 • Tự soi chiếu tâm tư
                  </span>
                </div>
                <p className="text-xs text-muted leading-relaxed">
                  Lời quẻ dân gian tựa chiếc gương phản chiếu nỗi lòng, giúp nhận ra điều gì cần gìn giữ và điều gì nên buông bỏ.
                </p>
              </div>

              <div className="p-4 sm:p-5 rounded-2xl bg-surface/70 border border-line/70 text-left space-y-2 hover:bg-surface transition-all shadow-2xs hover:shadow-xs">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-full bg-accent/10 flex items-center justify-center text-accent shrink-0">
                    <Sun className="w-3.5 h-3.5 text-accent" />
                  </div>
                  <span className="text-xs font-bold uppercase tracking-wider text-accent font-display">
                    03 • Thuận lẽ tự nhiên
                  </span>
                </div>
                <p className="text-xs text-muted leading-relaxed">
                  Quẻ lành hay quẻ nhẫn nại đều hướng về đạo lý làm người. Tâm an vạn sự ắt sẽ hanh thông, tự tại.
                </p>
              </div>
            </div>

            {/* Cultural & Legal Philosophy Banner */}
            <Card className="p-5 sm:p-6 rounded-2xl bg-surface/90 border border-line/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 mb-10 shadow-2xs">
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 rounded-2xl bg-accent/10 border border-accent/20 flex items-center justify-center text-accent shrink-0 shadow-2xs">
                  <Scale className="w-5 h-5 text-accent" />
                </div>
                <div>
                  <h4 className="font-display font-bold text-base text-ink mb-1">
                    Chiêm nghiệm văn hóa — Không mê tín dị đoan
                  </h4>
                  <p className="text-xs sm:text-sm text-muted leading-relaxed max-w-xl">
                    Trải nghiệm chiêm nghiệm văn hóa, không phải dự báo chắc chắn tương lai. Tin Lắm Tâm Linh hướng tới việc tiếp nhận di sản tập tục dân gian như một liệu pháp tinh thần tích cực, vun bồi sự bình an và trân trọng khoảnh khắc hiện tại.
                  </p>
                </div>
              </div>

              <div className="space-y-2 text-xs text-muted shrink-0 pl-0 sm:pl-4 border-t sm:border-t-0 sm:border-l border-line/60 pt-3 sm:pt-0 w-full sm:w-auto">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="font-medium text-ink/80">Miễn phí trải nghiệm</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="font-medium text-ink/80">Không quảng cáo thương mại</span>
                </div>
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="font-medium text-ink/80">Chỉ nhập điều bạn muốn chia sẻ</span>
                </div>
              </div>
            </Card>
          </div>
        )}

        {/* =========================================================================
            BƯỚC 3: KẾT QUẢ CHIÊM NGHIỆM (IMAGE 3)
           ========================================================================= */}
        {step === 3 && currentResult && (
          <div className={`tltl-reading transition-all duration-300 ${isZenMode ? "xinxam-zen-container" : ""}`}>
            {/* Top Consolidated Breadcrumb & Step Badge */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted mb-6 pb-3.5 border-b border-line/80">
              <nav aria-label="Breadcrumb" className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={onBackToExperienceHome ?? returnToTopicSelection}
                  className="min-h-11 hover:text-accent cursor-pointer transition-colors"
                >
                  Trải nghiệm
                </button>
                <span className="text-line">›</span>
                <button
                  type="button"
                  onClick={returnToTopicSelection}
                  className="hover:text-accent cursor-pointer transition-colors"
                >
                  Xin xăm ({selectedTopic})
                </button>
                <span className="text-line">›</span>
                <span className="text-accent font-semibold">Thẻ số {currentResult.stickNumber}</span>
              </nav>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-pressed={isZenMode}
                  onClick={() => setIsZenMode((prev) => !prev)}
                  className={`inline-flex min-h-11 items-center gap-1.5 px-3.5 py-1.5 rounded-full border text-xs font-medium transition-all cursor-pointer shadow-2xs ${
                    isZenMode
                      ? "bg-action text-white border-accent shadow-xs"
                      : "bg-surface hover:bg-surface-soft border-line text-ink hover:border-accent/40"
                  }`}
                  title={isZenMode ? "Trở về chế độ thông thường" : "Chế độ tĩnh tâm (Tối ưu không gian đọc quẻ, giảm phân tán)"}
                >
                  {isZenMode ? (
                    <>
                      <Minimize2 className="w-3.5 h-3.5" />
                      <span>Thoát tĩnh tâm</span>
                    </>
                  ) : (
                    <>
                      <Maximize2 className="w-3.5 h-3.5 text-accent" />
                      <span>Chế độ tĩnh tâm</span>
                    </>
                  )}
                </button>

                <div className="flex items-center gap-2 uppercase font-medium text-xs text-muted">
                  <span className="w-2 h-2 rounded-full bg-action inline-block" />
                  <span>Bước 3 / 3 · Chiêm nghiệm</span>
                </div>
              </div>
            </div>

            {/* Main Editorial Header */}
            <div className="mb-8 text-left max-w-3xl">
              <div className="text-xs font-bold uppercase tracking-wider text-accent mb-2 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-accent" />
                <span className="font-serif">Lời quẻ chiêm nghiệm</span>
                <span className="text-line">•</span>
                <span className="text-muted font-normal lowercase">vạn sự tùy duyên</span>
              </div>
              <h1 ref={readingTitle} tabIndex={-1} className="page-title mb-3 text-2xl sm:text-3xl lg:text-4xl text-ink font-display tracking-tight font-bold">
                Thẻ xăm số {currentResult.stickNumber}
              </h1>
              <p className="text-base text-muted">
                Chủ đề bạn chọn · <strong className="text-accent">{currentResult.topic}</strong>
              </p>
              {currentResult.reflectionQuestion?.trim() && (
                <details className="mt-3 max-w-2xl rounded-xl border border-line bg-surface px-4 text-left">
                  <summary className="cursor-pointer py-3 text-sm font-semibold text-ink">Xem lại câu hỏi của bạn</summary>
                  <p className="pb-4 whitespace-pre-wrap [overflow-wrap:anywhere] text-sm text-muted">{currentResult.reflectionQuestion}</p>
                </details>
              )}
            </div>

            {/* Two Column Layout: Sacred Bamboo Slip & Literary Essay (Balanced 6-6 Grid) */}
            <div className={`grid grid-cols-1 lg:grid-cols-12 ${isZenMode ? "gap-10" : "gap-8"} mb-12 items-start`}>
              {/* Left Column (6 columns): The Sacred Parchment Bamboo Slip + Quick Actions (Sticky on desktop) */}
              <div className="lg:col-span-6 space-y-4 lg:sticky lg:top-24 self-start">
                <div className="xinxam-sacred-card p-5 sm:p-7 relative overflow-hidden text-center rounded-3xl bg-surface border border-amber-700/30 shadow-sm bg-gradient-to-b from-amber-400/10 via-transparent to-amber-600/5">
                  {/* Subtle decorative corner marks (inset 14px) */}
                  <div className="absolute top-3.5 left-3.5 w-4 h-4 border-t-2 border-l-2 border-amber-800/30 dark:border-amber-400/40 rounded-tl-sm pointer-events-none" />
                  <div className="absolute top-3.5 right-3.5 w-4 h-4 border-t-2 border-r-2 border-amber-800/30 dark:border-amber-400/40 rounded-tr-sm pointer-events-none" />
                  <div className="absolute bottom-3.5 left-3.5 w-4 h-4 border-b-2 border-l-2 border-amber-800/30 dark:border-amber-400/40 rounded-bl-sm pointer-events-none" />
                  <div className="absolute bottom-3.5 right-3.5 w-4 h-4 border-b-2 border-r-2 border-amber-800/30 dark:border-amber-400/40 rounded-br-sm pointer-events-none" />

                  {/* Card Header */}
                  <div className="relative z-10">
                    <div className="flex flex-wrap gap-2 items-center justify-between text-xs uppercase tracking-wider text-muted font-medium mb-4 border-b border-line/60 pb-3">
                      <span className="flex items-center gap-1.5 font-semibold text-accent font-serif tracking-wider">
                        <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                        <span>Thẻ chiêm nghiệm</span>
                      </span>
                      <span className="text-[11px] font-semibold text-muted tracking-widest uppercase">
                        {currentResult.region}
                      </span>
                    </div>

                    <h2 className="section-title text-xl sm:text-2xl leading-snug mb-5 text-ink font-display font-bold">
                      Lời thơ
                    </h2>

                    {/* 4-Line Poem in Center with traditional parchment aesthetic & breathing room */}
                    <div className="relative -mx-4 sm:mx-0 mt-4 mb-5 py-5 px-1 sm:px-4 rounded-2xl bg-gradient-to-b from-amber-500/[0.08] via-amber-500/[0.02] to-amber-500/[0.06] border border-amber-900/15 dark:border-amber-400/20 shadow-inner flex flex-col justify-center">
                      {/* Decorative lotus watermark with rounded clipping */}
                      <div className="absolute inset-0 rounded-2xl overflow-hidden pointer-events-none flex items-center justify-center">
                        <Flower2 className="w-48 h-48 text-accent opacity-[0.04] dark:opacity-[0.06]" />
                      </div>


                      <div className="font-serif font-medium text-[14px] min-[375px]:text-base sm:text-lg text-ink leading-relaxed text-center space-y-2 text-balance relative z-10 select-text">
                        <p className="m-0 tracking-normal whitespace-normal [overflow-wrap:anywhere]">“{currentResult.poem.line1}</p>
                        <p className="m-0 tracking-normal whitespace-normal [overflow-wrap:anywhere]">{currentResult.poem.line2}</p>
                        <p className="m-0 tracking-normal whitespace-normal [overflow-wrap:anywhere]">{currentResult.poem.line3}</p>
                        <p className="m-0 tracking-normal whitespace-normal [overflow-wrap:anywhere]">{currentResult.poem.line4}”</p>
                      </div>
                    </div>
                  </div>

                  {/* Card Bottom: Traditional Seal & Insight */}
                  <div className="relative z-10 pt-4 border-t border-line/60 flex items-center justify-between text-xs text-muted">
                    <span className="text-left text-sm font-medium text-ink">{currentResult.topic}</span>

                    {/* Red Traditional Lacquer Stamp */}
                    <div className="w-16 h-16 shrink-0 rounded-2xl border-2 border-[#b82e2e]/40 p-1 flex items-center justify-center rotate-[-3deg] shadow-xs bg-accent/5">
                      <div className="w-full h-full rounded-xl bg-gradient-to-br from-[#9c1d25] via-[#85161d] to-[#6d0f14] border border-[#f3cca0]/60 flex flex-col items-center justify-center text-[#faebd7] font-serif font-bold text-[11px] leading-tight shadow-inner select-none">
                        <span data-xam-seal="" className="text-center text-[10px] leading-4">{currentResult.sealText}</span>
                      </div>
                    </div>

                    <span className="text-sm font-serif text-muted">Số {currentResult.stickNumber}</span>
                  </div>
                </div>

                <p className="px-2 text-xs text-muted/80 italic text-center font-serif">
                  Lời quẻ gợi mở suy ngẫm, không dự đoán tương lai.
                </p>
                  {isCardSaved ? (
                    <div className="w-full min-h-[44px] rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 font-semibold text-xs sm:text-sm flex items-center justify-center gap-2 select-none shadow-2xs px-3 py-2.5">
                      <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>Đã lưu vào Góc của tôi</span>
                    </div>
                  ) : (
                    <Button
                      variant="default"
                      size="lg"
                      onClick={handleSaveResult}
                      disabled={saving} aria-busy={saving}
                      className="w-full min-w-0 whitespace-nowrap px-4 font-semibold shadow-md transition-all active:scale-98"
                    >
                      <Bookmark className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {saving ? "Đang lưu…" : isLoggedIn ? "Lưu vào Góc của tôi" : "Đăng nhập để lưu"}
                      </span>
                    </Button>
                  )}
              </div>

              {/* Right Column (6 columns): Natural Cognitive Reading Flow */}
              <div className="lg:col-span-6 min-w-0 [overflow-wrap:anywhere] space-y-7 text-ink">
                {/* 1. Một điều để ngẫm - ĐƯỢC ƯU TIÊN HÀNG ĐẦU */}
                <section aria-labelledby="xam-reflection-title" className="space-y-4">
                  <div className="flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-accent inline-block" />
                      <h2
                        id="xam-reflection-title"
                        className="font-display text-xl sm:text-2xl font-bold text-ink"
                      >
                        Một điều để ngẫm
                      </h2>
                    </div>
                  </div>

                  {!isDuplicatePoem && currentResult.quote && (
                    <blockquote className="border-l-3 border-accent pl-4 py-3 font-serif italic text-base sm:text-lg text-ink/90 bg-accent-soft/30 rounded-r-2xl leading-relaxed">
                      “{currentResult.quote}”
                    </blockquote>
                  )}

                  <div className="space-y-4 text-base sm:text-[17px] text-ink leading-relaxed font-sans">
                    {currentResult.reflectionParagraphs.map((paragraph, index) => (
                      <p key={index} className="leading-relaxed">{paragraph}</p>
                    ))}
                  </div>

                </section>

                

                {/* 3. Luận giải chuyên sâu đa tầng (Được bố trí như lời mời đào sâu tri thức tự nhiên) */}
                

                

                {/* 3. Bài học cuộc sống (Tips) - MỞ HOÀN TOÀN */}


                {currentResult.tips.length > 0 && (
                  <section className="space-y-3.5">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full bg-accent inline-block" />
                      <h3 className="font-display text-lg sm:text-xl font-semibold text-ink">
                        Gợi ý và lưu ý
                      </h3>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {currentResult.tips.map((tip, index) => (
                        <div
                          key={index}
                          className={tip.title === "Gợi ý do AI tạo"
                            ? "sm:col-span-2 rounded-2xl border border-accent/30 bg-accent/5 p-5 space-y-3"
                            : "rounded-xl border border-line bg-surface p-4 space-y-2"}
                        >
                          <h4 className="font-semibold text-sm text-ink">
                            {tip.title}
                          </h4>
                          <p className="whitespace-pre-line text-[15px] text-ink leading-relaxed">
                            {tip.desc}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {currentDrawId && !currentResult.aiExplanation?.content?.trim() &&
                  canReadDraw(
                    import.meta.env.PROD,
                    isLoggedIn,
                    currentDrawId,
                    import.meta.env.VITE_READING_AI_ENABLED === "true",
                  ) &&
                  isSessionCurrent(readingSession) && (
                    <XamReading key={currentDrawId} generation={readingSession} drawId={currentDrawId}
                      topic={currentResult.topic} question={currentResult.reflectionQuestion} />
                )}

                {/* 4. Thực hành an yên hôm nay */}
                {currentResult.microAction.title && currentResult.microAction.desc && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-bold uppercase tracking-wider text-accent flex items-center gap-1.5">
                        <Flower2 className="w-3.5 h-3.5" />
                        <span>Thực hành an yên hôm nay</span>
                      </div>
                      <span className="text-xs text-muted font-medium">
                        {currentResult.microAction.duration}
                      </span>
                    </div>

                    <div className="p-5 rounded-xl bg-surface/80 border border-line flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h4 className="font-display font-semibold text-base text-ink mb-1">
                          {currentResult.microAction.title}
                        </h4>
                        <p className="text-xs sm:text-sm text-muted leading-relaxed">
                          {currentResult.microAction.desc}
                        </p>
                      </div>

                      <button
                        type="button"
                        aria-pressed={isActionDone}
                        onClick={() => setIsActionDone((value) => !value)}
                        className={`min-h-11 px-4 py-2.5 rounded-full text-xs font-semibold transition-all flex items-center gap-1.5 flex-shrink-0 cursor-pointer ${
                          isActionDone
                            ? "bg-success-soft text-success shadow-2xs"
                            : "bg-surface border border-line text-accent hover:bg-surface-soft"
                        }`}
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>
                          {isActionDone ? "Đã thực hiện xong" : "Đánh dấu đã thực hiện"}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                <div className="w-full h-px bg-line/60" />

                {/* 5. Góc nhìn văn hóa dân gian - MỞ HOÀN TOÀN */}
                {currentResult.culturalAspect && (
                  <div className="p-5 rounded-2xl bg-gradient-to-br from-amber-500/[0.05] via-surface to-amber-500/[0.02] border border-amber-900/15 dark:border-amber-500/20 shadow-2xs space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-accent">
                      <BookOpen className="h-4 w-4" />
                      <span>Góc nhìn văn hóa dân gian</span>
                    </div>
                    <p className="text-sm text-muted leading-relaxed">
                      {currentResult.culturalAspect}
                    </p>
                  </div>
                )}

                {onGoToExplore && (
                  <div className="flex items-center justify-end pt-1">
                    <button
                      type="button"
                      onClick={onGoToExplore}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-muted hover:text-accent transition-colors cursor-pointer"
                    >
                      <span>Khám phá thêm nét đẹp văn hóa</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                )}

                <div className="space-y-3 pt-1">


                  <Button
                    variant="outline"
                    size="lg"
                    onClick={() => {
                      returnToTopicSelection();
                      window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
                    }}
                    className="w-full min-w-0 whitespace-nowrap px-4 text-ink bg-surface/70 hover:bg-surface-soft border-line/80 hover:border-accent/40 shadow-2xs"
                  >
                    <RotateCcw className="h-4 w-4 text-muted" aria-hidden="true" />
                    <span>Chọn lại chủ đề</span>
                  </Button>

                  {onGoToXinKeo && (
                    <button
                      type="button"
                      onClick={() => onGoToXinKeo(currentDrawId || "")}
                      className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-accent/8 via-surface to-accent/5 border border-accent/25 hover:border-accent/45 flex items-center justify-between text-left transition-all group cursor-pointer shadow-2xs hover:shadow-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-accent/10 border border-accent/20 flex items-center justify-center text-accent shrink-0">
                          <Compass className="h-4 w-4 text-accent" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-accent font-serif">Nối quẻ với Xin keo</div>
                          <div className="text-xs text-muted whitespace-normal">Tiếp tục với thẻ xăm này</div>
                        </div>
                      </div>
                      <ArrowRight className="h-4 w-4 text-accent transition-transform group-hover:translate-x-1 shrink-0" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Bottom Caution Banner */}
            <div className="p-4 rounded-xl bg-surface/60 border border-line flex items-center gap-3 text-xs text-muted leading-relaxed mb-12">
              <ShieldCheck className="w-4 h-4 text-accent flex-shrink-0" />
              <span>
                Thông tin dùng để tham khảo và chiêm nghiệm văn hóa dân gian, nuôi dưỡng tâm an; không mang tính dự báo tương lai hay quyết định thay bạn.
              </span>
            </div>
          </div>
        )}

        {/* =========================================================================
            MODAL HƯỚNG DẪN CHIÊM NGHIỆM (Step 2)
           ========================================================================= */}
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
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-control text-muted transition-colors hover:bg-surface-soft hover:text-ink"
              >
                <span aria-hidden="true">✕</span>
              </button>
            </div>

            <ol className="list-decimal space-y-4 pl-5 text-sm leading-relaxed text-ink">
              <li>
                <strong>Dừng lại một chút.</strong>{" "}
                Thả lỏng và nghĩ về điều bạn muốn chiêm nghiệm.
              </li>

              <li>
                <strong>Rút một thẻ.</strong>{" "}
                Bấm “Thành tâm lắc ống xăm” để bắt đầu tương tác.
              </li>

              <li>
                <strong>Đọc và chọn điều phù hợp.</strong>{" "}
                Xem lời gợi mở, rồi thử một hành động nhỏ nếu bạn muốn.
                Nội dung không dự đoán tương lai hay quyết định thay bạn.
              </li>
            </ol>

            <p className="mt-5 rounded-xl bg-surface-soft p-4 text-sm leading-relaxed text-muted">
              Số thẻ có thể thay đổi theo thư viện nội dung đã được duyệt.
            </p>

            <Button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="mt-6 w-full"
            >
              Tôi đã hiểu
            </Button>
          </AppDialog>
        )}

      </main>
    </div>
  );
};

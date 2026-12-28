import React, {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Landmark,
  Send,
  Sparkles,
  RotateCcw,
  Clock,
  ShieldCheck,
  Heart,
  AlertCircle,
  HelpCircle,
} from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Badge } from "@/src/components/ui/badge";
import { Textarea } from "@/src/components/ui/textarea";
import { SceneErrorBoundary } from "../components/SceneErrorBoundary";
import { useJadeDecoration } from "../hooks/useJadeDecoration";
import {
  JadeDecorationControl,
  MAIN_OFFERING_CATALOG,
  DECORATION_CATALOG,
  type OfferingCardItem,
} from "../components/JadeDecorationControl";
import type { DecorationId } from "../components/createDigitalDecoration";

const ALL_OFFERINGS: OfferingCardItem[] = [...MAIN_OFFERING_CATALOG];

const SanctuaryScene = lazy(() =>
  import("../components/SanctuaryScene").then((module) => ({
    default: module.SanctuaryScene,
  })),
);

interface AncestorAltarScreenProps {
  currentUserEmail?: string;
  onBack: () => void;
  isLoggedIn: boolean;
  onSaveTribute: (content: string, requestId: string) => boolean | Promise<boolean>;
  initialCodes?: string[];
  initialRequestId?: string;
  pendingSaveResult?: Promise<boolean>;
  initialContent?: string;
  onDraftChange?: (content: string | null, codes: string[], requestId?: string) => void;
}

interface SubmittedPrayer {
  id: string;
  content: string;
  offeringName: string;
  submittedAt: Date;
}

const sceneIds: Record<string, DecorationId | null> = {
  BOILED_CHICKEN: "boiled-chicken",
  STICKY_RICE: "sticky-rice",
  WATERMELON: "watermelon",
  FRUIT_PLATE: "fruit-plate",
};

const TRIBUTE_SUGGESTIONS = [
  {
    label: "Nhớ ông bà",
    text: "Con kính nhớ công ơn dưỡng dục sinh thành của ông bà tổ tiên. Nguyện sống trọn đạo, gìn giữ nếp nhà thảo thơm.",
  },
  {
    label: "Gia đình bình an",
    text: "Cúi xin tiên tổ chở che cho gia đạo thuận hòa, trong ấm ngoài êm, mẹ cha mạnh khỏe, cháu con an vui.",
  },
  {
    label: "Một lời cảm ơn",
    text: "Hôm nay lòng con lắng lại, thành tâm gửi nén tâm nhang tri ân cội nguồn đã cho con hình hài và cuộc sống hôm nay.",
  },
  {
    label: "Mùa thi & Vượt khó",
    text: "Con cúi xin ông bà tổ tiên độ trì cho con vững tâm bền chí, trí tuệ hanh thông, vượt qua kỳ thi và thử thách sắp tới.",
  },
];

export const AncestorAltarScreen: React.FC<AncestorAltarScreenProps> = ({
  currentUserEmail,
  onBack,
  isLoggedIn,
  onSaveTribute,
  initialContent = "",
  initialCodes = [],
  initialRequestId,
  pendingSaveResult,
  onDraftChange,
}) => {
  const [tribute, setTribute] = useState(initialContent);
  const tributeInput = React.useRef<HTMLTextAreaElement>(null);
  const [submitted, setSubmitted] = useState(false);
  const [resumedSave] = useState(() => pendingSaveResult);
  const [isSubmitting, setIsSubmitting] = useState(Boolean(resumedSave));
  const [slowSubmission, setSlowSubmission] = useState(false);
  useEffect(() => {
    if (!isSubmitting) {
      setSlowSubmission(false);
      return;
    }
    const timer = window.setTimeout(() => setSlowSubmission(true), 5000);
    return () => window.clearTimeout(timer);
  }, [isSubmitting]);
  const [saveError, setSaveError] = useState("");
  const [itemError, setItemError] = useState("");
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [incenseTrigger, setIncenseTrigger] = useState(0);
  const [recentPrayers, setRecentPrayers] = useState<SubmittedPrayer[]>([]);
  const [pendingSuggestion, setPendingSuggestion] = useState<string | null>(
    null,
  );

  const audioRef = useRef<HTMLAudioElement>(null);
  const jadeDecoration = useJadeDecoration(currentUserEmail);
  const offeringLock = useRef(false);
  const altarActive = useRef(false);
  React.useLayoutEffect(() => {
    altarActive.current = true;
    return () => { altarActive.current = false; };
  }, []);

  // Danh sách các mã lễ vật đang được chọn xem trước trên bàn thờ 3D (mặc định trống thanh tịnh khi mới vào)
  const [selectedCodes, setSelectedCodes] = useState<string[]>(() => initialCodes);
  const tributeAttempt = useRef(initialRequestId
    ? { text: initialContent.trim(), id: initialRequestId } : null);
  const inventoryStarted = useRef(false);
  useEffect(() => {
    if (jadeDecoration.loading) inventoryStarted.current = true;
    if (inventoryStarted.current && !jadeDecoration.loading && !jadeDecoration.error &&
        !jadeDecoration.items.some(item => item.code === "BOILED_CHICKEN" && item.quantity > 0)) {
      setSelectedCodes(old => old.includes("BOILED_CHICKEN")
        ? old.filter(code => code !== "BOILED_CHICKEN") : old);
    }
  }, [jadeDecoration.items, jadeDecoration.loading, jadeDecoration.error]);

  // Danh sách các mã lễ vật đã được dâng lễ thành công
  const [placedCodes, setPlacedCodes] = useState<string[]>([]);

  // Bật/tắt chọn từng lễ vật (Multi-select)
  const handleToggleCode = (code: string) => {
    setSelectedCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

  // Làm mới bàn thờ về thanh tịnh
  const handleClearAltar = () => {
    setSelectedCodes([]);
    setPlacedCodes([]);
  };

  // Map các mã đang chọn sang DecorationId cho Three.js scene
  const activeSceneDecorations: DecorationId[] = useMemo(() => {
    const ids: DecorationId[] = [];
    for (const code of new Set([...placedCodes, ...selectedCodes])) {
      const decId = sceneIds[code];
      if (decId) ids.push(decId);
    }
    return ids;
  }, [placedCodes, selectedCodes]);

  React.useLayoutEffect(() => {
    if (submitted) {
      tributeAttempt.current = null;
      onDraftChange?.(null, []);
      return;
    }
    if (tributeAttempt.current?.text !== tribute.trim()) tributeAttempt.current = null;
    onDraftChange?.(tribute, selectedCodes, tributeAttempt.current?.id);
  }, [tribute, submitted, selectedCodes, onDraftChange]);

  // Audio background manager
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    let disposed = false;
    audio.volume = 0.2;

    const playBackgroundMusic = async () => {
      try {
        await audio.play();
        if (!disposed) setMusicPlaying(true);
      } catch {
        if (!disposed) setMusicPlaying(false);
      }
    };

    void playBackgroundMusic();

    const resumeOnGesture = (event: Event) => {
      const target = event.target;
      if (target instanceof Element && target.closest("[data-audio-toggle]")) {
        return;
      }
      if (audio.paused) void playBackgroundMusic();
    };
    document.addEventListener("pointerdown", resumeOnGesture, { once: true });

    return () => {
      disposed = true;
      document.removeEventListener("pointerdown", resumeOnGesture);
      audio.pause();
    };
  }, []);

  const toggleMusic = async () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!audio.paused) {
      audio.pause();
      setMusicPlaying(false);
      return;
    }

    try {
      await audio.play();
      setMusicPlaying(true);
    } catch {
      setMusicPlaying(false);
    }
  };

  // Quick suggestion handler with safe confirmation when content exists
  const handleApplySuggestion = (text: string) => {
    if (isSubmitting) return;
    const current = tribute.trim();
    if (current && current !== text) {
      setPendingSuggestion(text);
    } else {
      setTribute(text);
      setPendingSuggestion(null);
      tributeInput.current?.focus();
      setSubmitted(false);
      setSaveError("");
    }
  };

  const confirmApplySuggestion = () => {
    if (pendingSuggestion && !isSubmitting) {
      setTribute(pendingSuggestion);
      tributeInput.current?.focus();
      setPendingSuggestion(null);
      setSubmitted(false);
      setSaveError("");
    }
  };

  const completeTribute = React.useCallback((cleanContent: string, codes: string[]) => {
      setSubmitted(true);
      // Ghi nhận toàn bộ các món đang chọn thành Đã bày
      setPlacedCodes(old => Array.from(new Set([...old, ...codes])));
      // Kích hoạt thắp hương lòng & chuông ngân 3D
      setIncenseTrigger((prev) => prev + 1);

      const offeringNames = codes
        .map((code) => ALL_OFFERINGS.find((o) => o.code === code)?.name)
        .filter(Boolean)
        .join(", ");

      setRecentPrayers((prayers) => [
        {
          id: crypto.randomUUID(),
          content: cleanContent,
          offeringName: offeringNames || "Lễ vật gia tiên",
          submittedAt: new Date(),
        },
        ...prayers,
      ]);
  }, []);

  const originalTribute = useRef({ text: initialContent.trim(), codes: initialCodes });
  useEffect(() => {
    if (!resumedSave) return;
    let active = true;
    const finish = (saved: boolean) => {
      if (!active || !altarActive.current) return;
      setIsSubmitting(false);
      if (saved) completeTribute(originalTribute.current.text, originalTribute.current.codes);
      else setSaveError("Chưa xác nhận được lời tri ân. Bạn có thể kiểm tra Góc của tôi hoặc thử lại.");
    };
    void resumedSave.then(finish, () => finish(false));
    return () => { active = false; };
  }, [resumedSave, completeTribute]);

  // Complete offering and tribute submission
  const handleCompleteOffering = async () => {
    const cleanContent = tribute.trim();
    if (!cleanContent || isSubmitting || offeringLock.current || pendingSuggestion ||
        jadeDecoration.busy || jadeDecoration.loading || selectedCodes.length === 0) return;

    offeringLock.current = true;
    setIsSubmitting(true);
    setSaveError("");
    setItemError("");
    try {
      if (selectedCodes.includes("BOILED_CHICKEN")) {
        const owned = jadeDecoration.items.some(item => item.code === "BOILED_CHICKEN" && item.quantity > 0);
        if (!owned || !(await jadeDecoration.change("BOILED_CHICKEN"))) {
          if (altarActive.current) setItemError("Chưa xác nhận được đĩa gà. Hãy kiểm tra kho hoặc bỏ chọn món này. Lời tri ân chưa được gửi.");
          return;
        }
      }
      if (!altarActive.current) return;
      const attempt = tributeAttempt.current ?? { text: cleanContent, id: crypto.randomUUID() };
      tributeAttempt.current = attempt;
      onDraftChange?.(tribute, selectedCodes, attempt.id);
      const saved = await onSaveTribute(cleanContent, attempt.id);
      if (!altarActive.current) return;
      if (saved !== true) {
        if (isLoggedIn) setSaveError("Chưa xác nhận được lời tri ân. Nội dung vẫn được giữ trên màn hình này.");
        return;
      }
      completeTribute(cleanContent, selectedCodes);
    } catch {
      if (altarActive.current) setSaveError("Nghi thức chưa hoàn tất. Hãy kiểm tra kết nối và thử lại.");
    } finally {
      offeringLock.current = false;
      if (altarActive.current) setIsSubmitting(false);
    }
  };

  const handleResetForNewTribute = () => {
    setSubmitted(false);
    setTribute("");
    setSaveError("");
    setItemError("");
  };

  const placedOfferingObjects = ALL_OFFERINGS.filter((o) =>
    placedCodes.includes(o.code),
  );
  const currentOfferingName =
    placedOfferingObjects.length > 0
      ? placedOfferingObjects.map((o) => o.name).join(", ")
      : selectedCodes.length > 0
        ? selectedCodes
            .map((c) => ALL_OFFERINGS.find((o) => o.code === c)?.name)
            .filter(Boolean)
            .join(", ")
        : "Chưa bày lễ vật";

  return (
    <div className="screen-shell">
      {/* Background audio element */}
      <audio ref={audioRef} src="/audio/somnium.mp3" loop preload="auto" />

      <main className="page-container max-w-7xl mx-auto px-4 sm:px-6 py-2 sm:py-3">
        {/* Compact Header: Nav & Title */}
        <header className="mb-2.5 sm:mb-3">
          <div className="flex items-center justify-between gap-3 text-xs mb-1 text-stone-600 dark:text-stone-400">
            <button
              onClick={onBack}
              className="inline-flex cursor-pointer items-center gap-1.5 font-medium transition-colors hover:text-accent"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Về Trải nghiệm</span>
            </button>
            <Badge
              variant="outline"
              className="border-amber-400/40 bg-amber-500/10 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:text-amber-300"
            >
              Nếp nhà Việt · Cội nguồn tâm linh
            </Badge>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
            <div>
              <h1
                tabIndex={-1}
                className="font-display text-2xl sm:text-3xl font-bold text-ink outline-none tracking-tight"
              >
                Không gian gia tiên
              </h1>
              <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-300 mt-0.5">
                Một khoảng lặng để hướng về nguồn cội và gửi lời biết ơn.
              </p>
            </div>
          </div>
        </header>

        {/* Desktop 2-column layout (~60–65% left 3D, ~35–40% right action panel) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
          {/* CỘT TRÁI: 3D Altar Scene (lg:col-span-7 xl:col-span-8, sticky on desktop) */}
          <section
            aria-label="Cảnh bàn thờ 3D tương tác"
            className="lg:col-span-7 xl:col-span-8 w-full flex flex-col lg:sticky lg:top-3 z-10"
          >
            <div className="h-[380px] sm:h-[440px] lg:h-[510px] xl:h-[540px] w-full">
              <SceneErrorBoundary title="Không gian bàn thờ 3D tạm gián đoạn">
                <Suspense
                  fallback={
                    <div
                      role="status"
                      className="rounded-2xl border border-line bg-surface p-12 text-center shadow-xs flex flex-col items-center justify-center h-full min-h-[360px]"
                    >
                      <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-amber-600 border-t-transparent" />
                      <p className="text-sm font-medium text-stone-600 dark:text-stone-300">
                        Đang chuẩn bị không gian bàn thờ gia tiên…
                      </p>
                    </div>
                  }
                >
                  <SanctuaryScene
                    decorations={activeSceneDecorations}
                    triggerIncense={incenseTrigger}
                    musicPlaying={musicPlaying}
                    onToggleMusic={toggleMusic}
                  />
                </Suspense>
              </SceneErrorBoundary>
            </div>
          </section>

          {/* CỘT PHẢI: Bảng thao tác 3 bước (lg:col-span-5 xl:col-span-4) */}
          <section
            aria-label="Bảng thao tác dâng lễ gia tiên"
            className="lg:col-span-5 xl:col-span-4 flex flex-col gap-3 w-full"
          >
            {/* 1. CHỌN LỄ VẬT (Hỗ trợ chọn nhiều món, gà, xôi, dưa hấu, trái cây) */}
            <JadeDecorationControl
              state={{ ...jadeDecoration, busy: jadeDecoration.busy || isSubmitting }}
              selectedCodes={selectedCodes}
              onToggleCode={handleToggleCode}
              placedCodes={placedCodes}
              onClearPlaced={handleClearAltar}
            />

            {/* 2. VIẾT LỜI TRI ÂN HOẶC THẺ TÓM TẮT THÀNH CÔNG */}
            {!submitted ? (
              <div className="rounded-2xl border border-line bg-surface p-3.5 sm:p-4 shadow-xs space-y-2.5">
                <div className="flex items-center justify-between border-b border-line/60 pb-2">
                  <label
                    htmlFor="tribute-input"
                    className="text-xs sm:text-sm font-bold tracking-wide text-ink font-serif flex items-center gap-1.5"
                  >
                    <Heart className="w-3.5 h-3.5 text-accent" />
                    <span>2. Lời tri ân của bạn</span>
                  </label>
                  <span id="tribute-count" className="text-xs tabular-nums text-muted">
                    {tribute.length} / 1000 ký tự
                  </span>
                </div>

                {/* 3 Quick Suggestions */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-[11px] font-medium text-muted">
                      Lời gợi ý
                    </span>
                    <span className="text-[10px] text-stone-400">
                      Chọn để viết nhanh
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {TRIBUTE_SUGGESTIONS.map((sugg) => (
                      <button
                        key={sugg.label}
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handleApplySuggestion(sugg.text)}
                        className="min-h-11 rounded-full border border-line bg-surface-soft hover:bg-surface hover:border-amber-600/40 px-3 py-2 text-sm font-medium text-ink transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {sugg.label}
                      </button>
                    ))}
                  </div>

                  {/* Confirmation prompt when overwriting custom text */}
                  {pendingSuggestion && (
                    <div
                      role="alert"
                      className="mt-2 p-2 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs text-amber-950 dark:text-amber-200 flex flex-col gap-1.5 animate-fadeIn"
                    >
                      <div className="flex items-start gap-1.5">
                        <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                        <span>
                          Bạn có muốn thay lời đang viết bằng lời gợi ý này?
                          <span className="mt-2 block text-sm leading-relaxed">“{pendingSuggestion}”</span>
                        </span>
                      </div>
                      <div className="flex flex-wrap justify-end gap-2 pt-1 [&>button]:min-h-11">
                        <button
                          type="button"
                          onClick={() => {
                            setPendingSuggestion(null);
                            tributeInput.current?.focus();
                          }}
                          className="px-2 py-0.5 text-xs rounded-lg border border-line bg-surface text-stone-600 hover:text-ink cursor-pointer"
                        >
                          Giữ lời đang viết
                        </button>
                        <button
                          type="button"
                          onClick={confirmApplySuggestion}
                          className="px-2 py-0.5 text-xs rounded-lg font-semibold bg-amber-700 text-white hover:bg-amber-800 cursor-pointer"
                        >
                          Dùng lời gợi ý
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Textarea input */}
                <Textarea
                  id="tribute-input"
                  ref={tributeInput}
                  readOnly={isSubmitting}
                  aria-describedby="tribute-count tribute-next-step"
                  value={tribute}
                  onChange={(event) => {
                    setTribute(event.target.value);
                    setSaveError("");
                    setItemError("");
                    setPendingSuggestion(null);
                  }}
                  aria-label="Lời tri ân của bạn"
                  maxLength={1000}
                  placeholder="Viết điều bạn muốn gửi đến ông bà, tổ tiên…"
                  className="min-h-20 sm:min-h-22 rounded-xl border border-line bg-surface-soft/60 p-2.5 text-xs sm:text-sm leading-relaxed text-ink placeholder:text-stone-400 focus:border-amber-600 focus:bg-surface focus:ring-2 focus:ring-amber-500/20"
                />

                {tribute.trim() && !isSubmitting && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                    <span>Bản nháp chỉ được giữ khi chuyển trang trong ứng dụng. Tải lại sẽ mất nội dung.</span>
                    <button type="button" className="min-h-11 font-semibold text-accent underline"
                      onClick={() => {
                        if (offeringLock.current || !window.confirm("Xóa lời tri ân đang viết? Lễ vật đã chọn vẫn được giữ.")) return;
                        setTribute("");
                        setPendingSuggestion(null);
                        setSaveError("");
                        tributeInput.current?.focus();
                      }}>
                      Xóa lời đang viết
                    </button>
                  </div>
                )}

                {/* Error announcements */}
                {saveError && (
                  <p
                    role="alert"
                    className="text-xs text-danger font-medium flex items-center gap-1.5"
                  >
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{saveError}</span>
                  </p>
                )}

                {itemError && (
                  <p
                    role="alert"
                    className="text-xs text-amber-700 dark:text-amber-300 font-medium flex items-center gap-1.5"
                  >
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{itemError}</span>
                  </p>
                )}

                {/* Action button: Dâng lễ và gửi lời tri ân */}
                <p id="tribute-next-step" role="status" className="text-sm leading-relaxed text-muted">
                  {isSubmitting && slowSubmission ? "Đang chờ máy chủ xác nhận. Bạn không cần bấm gửi lại."
                    : isSubmitting ? "Đang thực hiện nghi thức, bạn vui lòng chờ."
                    : pendingSuggestion ? "Hãy chọn giữ lời đang viết hoặc dùng lời gợi ý."
                    : jadeDecoration.loading || jadeDecoration.busy ? "Đang cập nhật lễ vật…"
                    : !selectedCodes.length && !tribute.trim() ? "Chọn lễ vật và viết lời tri ân để tiếp tục."
                    : !selectedCodes.length ? "Chọn ít nhất một lễ vật để tiếp tục."
                    : !tribute.trim() ? "Viết lời tri ân hoặc chọn một lời gợi ý để tiếp tục."
                    : "Bạn có thể đọc lại lời tri ân trước khi dâng lễ."}
                </p>
                <div className="pt-0.5">
                  <Button
                    type="button"
                    onClick={handleCompleteOffering}
                    aria-describedby="tribute-next-step"
                    aria-busy={isSubmitting}
                    disabled={
                      !tribute.trim() ||
                      Boolean(pendingSuggestion) ||
                      isSubmitting ||
                      jadeDecoration.loading || jadeDecoration.busy ||
                      selectedCodes.length === 0
                    }
                    className="w-full min-h-11 cursor-pointer gap-2 rounded-xl px-5 font-bold text-xs sm:text-sm tracking-wide shadow-md transition-all active:scale-[0.98] bg-gradient-to-r from-red-900 via-amber-800 to-red-900 text-white hover:from-red-800 hover:to-amber-700 shadow-amber-950/25 border border-amber-500/40 hover:border-amber-300 hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isSubmitting ? (
                      <>
                        <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                        <span>Đang dâng lễ &amp; gửi lời tri ân…</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4 text-amber-200" />
                        <span>{isLoggedIn ? "Dâng lễ và gửi lời tri ân" : "Đăng nhập để lưu lời tri ân"}</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>
            ) : (
              /* THẺ TÓM TẮT HOÀN TẤT TRẢI NGHIỆM (Tribute Summary Card) */
              <div className="rounded-2xl border border-amber-600/35 bg-gradient-to-b from-amber-500/[0.08] to-amber-500/[0.03] p-5 shadow-xs space-y-4 animate-fadeIn">
                <div className="flex items-center gap-2.5 border-b border-amber-600/20 pb-3">
                  <div className="w-8 h-8 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <div>
                    <h3 className="font-serif font-bold text-sm text-ink">
                      Đã kính dâng lễ &amp; gửi tâm nguyện
                    </h3>
                    <p className="text-[11px] text-muted">
                      Hương thơm đã tỏa, lòng thành đã thấu
                    </p>
                  </div>
                </div>

                {/* Offering Placed Info */}
                <div className="bg-surface/80 rounded-xl p-3 border border-line text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-muted">
                      Lễ vật trên bàn thờ:
                    </span>
                    <Badge
                      variant="outline"
                      className="border-amber-500/30 text-amber-800 dark:text-amber-200 bg-amber-500/10 text-[10px]"
                    >
                      {currentOfferingName}
                    </Badge>
                  </div>
                </div>

                {/* Tribute Text Quote */}
                <div className="bg-surface/90 rounded-xl p-3.5 border border-amber-500/20 space-y-2">
                  <span className="text-[10px] font-semibold tracking-wider text-muted uppercase font-serif">
                    Tâm thư tri ân
                  </span>
                  <p className="text-xs sm:text-sm text-ink leading-relaxed font-serif italic whitespace-pre-wrap">
                    “{tribute}”
                  </p>
                  <div className="flex items-center justify-between pt-1 border-t border-line/40 text-[10px] text-muted">
                    <span className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-stone-400" />
                      <span>
                        {new Date().toLocaleTimeString("vi-VN", {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </span>
                    <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                      <ShieldCheck className="w-3 h-3" />
                      <span>
                        {isLoggedIn
                          ? "Đã lưu vào tài khoản"
                          : "Đã lưu trong trình duyệt"}
                      </span>
                    </span>
                  </div>
                </div>

                {/* CTA to submit another tribute */}
                <div className="pt-1 flex justify-end">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleResetForNewTribute}
                    className="w-full text-xs font-semibold border-amber-600/30 text-accent hover:bg-accent/5 cursor-pointer flex items-center justify-center gap-1.5 min-h-10 rounded-xl"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Gửi lời tri ân khác</span>
                  </Button>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Danh sách lời nguyện vừa gửi gần đây */}
        {recentPrayers.length > 0 && (
          <section aria-labelledby="recent-prayers-title" className="mt-8 mb-6">
            <div className="mb-3 flex items-center gap-2">
              <Clock
                className="h-4 w-4 text-amber-700 dark:text-amber-400"
                aria-hidden="true"
              />
              <h2
                id="recent-prayers-title"
                className="font-display text-sm font-bold text-ink"
              >
                Tâm nguyện vừa gửi trong phiên
              </h2>
            </div>
            <ul className="space-y-2.5">
              {recentPrayers.map((prayer) => (
                <li
                  key={prayer.id}
                  className="rounded-xl border border-line bg-surface/80 p-3.5 text-xs text-ink space-y-1.5"
                >
                  <div className="flex items-center justify-between text-[11px] text-muted">
                    <span className="font-semibold text-accent">
                      {prayer.offeringName}
                    </span>
                    <span>
                      {prayer.submittedAt.toLocaleTimeString("vi-VN", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap leading-relaxed font-serif italic text-stone-800 dark:text-stone-200">
                    “{prayer.content}”
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
};

import React, {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import "../styles/AncestorAltarScreen.css";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Heart,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { SceneErrorBoundary } from "../components/SceneErrorBoundary";
import { SchoolSupportNotice } from "../components/SchoolSupportNotice";
import { useJadeDecoration } from "../hooks/useJadeDecoration";
import {
  JadeDecorationControl,
  MAIN_OFFERING_CATALOG,
  type OfferingCardItem,
} from "../components/JadeDecorationControl";
import type { DecorationId } from "../components/createDigitalDecoration";
import {
  ANCESTOR_TRIBUTE_SUGGESTIONS,
  formatAltarOfferingSummary,
  formatAltarShareText,
  mergeRecentAltarPrayers,
  type AltarDisplayPrayer,
  type SavedAltarWish,
} from "../data/ancestorAltarData";

const ALL_OFFERINGS: OfferingCardItem[] = [...MAIN_OFFERING_CATALOG];
const OFFERING_NAME_BY_CODE: Record<string, string> = Object.fromEntries(
  ALL_OFFERINGS.map((item) => [item.code, item.name]),
);

const SanctuaryScene = lazy(() =>
  import("../components/SanctuaryScene").then((module) => ({
    default: module.SanctuaryScene,
  })),
);

interface AncestorAltarScreenProps {
  currentUserEmail?: string;
  onBack: () => void;
  onGoToMembership?: () => void;
  onGoToDiary?: () => void;
  savedTributes?: ReadonlyArray<SavedAltarWish>;
  isLoggedIn: boolean;
  onSaveTribute: (content: string, requestId: string) => boolean | Promise<boolean>;
  initialCodes?: string[];
  initialRequestId?: string;
  pendingSaveResult?: Promise<boolean>;
  initialContent?: string;
  onDraftChange?: (content: string | null, codes: string[], requestId?: string) => void;
}

const sceneIds: Record<string, DecorationId | null> = {
  BOILED_CHICKEN: "boiled-chicken",
  STICKY_RICE: "sticky-rice",
  WATERMELON: "watermelon",
  FRUIT_PLATE: "fruit-plate",
};

export const AncestorAltarScreen: React.FC<AncestorAltarScreenProps> = ({
  currentUserEmail,
  onBack,
  onGoToMembership,
  onGoToDiary,
  savedTributes = [],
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
  const [confirmingClearTribute, setConfirmingClearTribute] = useState(false);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">(
    "idle",
  );
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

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
  const [sessionPrayers, setSessionPrayers] = useState<AltarDisplayPrayer[]>([]);
  const [submittedAt, setSubmittedAt] = useState<Date | null>(null);
  const [pendingSuggestion, setPendingSuggestion] = useState<string | null>(
    null,
  );

  const audioRef = useRef<HTMLAudioElement>(null);
  const jadeDecoration = useJadeDecoration(currentUserEmail);
  const offeringLock = useRef(false);
  const altarActive = useRef(false);
  const equippedHydratedRef = useRef(false);

  React.useLayoutEffect(() => {
    altarActive.current = true;
    return () => {
      altarActive.current = false;
    };
  }, []);

  // Danh sách lễ vật đang chọn xem trước trên bàn thờ 3D (0 món = bàn thờ thanh tịnh)
  const [selectedCodes, setSelectedCodes] = useState<string[]>(
    () => initialCodes,
  );
  const [placedCodes, setPlacedCodes] = useState<string[]>([]);
  const tributeAttempt = useRef(
    initialRequestId
      ? { text: initialContent.trim(), id: initialRequestId }
      : null,
  );
  const inventoryStarted = useRef(false);

  // Tự đồng bộ trạng thái đĩa gà luộc đã bày từ BE khi mở màn
  useEffect(() => {
    if (
      !equippedHydratedRef.current &&
      initialCodes.length === 0 &&
      jadeDecoration.selected === "BOILED_CHICKEN"
    ) {
      equippedHydratedRef.current = true;
      setSelectedCodes((old) =>
        old.includes("BOILED_CHICKEN") ? old : [...old, "BOILED_CHICKEN"],
      );
      setPlacedCodes((old) =>
        old.includes("BOILED_CHICKEN") ? old : [...old, "BOILED_CHICKEN"],
      );
    }
  }, [initialCodes.length, jadeDecoration.selected]);

  // Gỡ đĩa gà luộc nếu kho không còn vật phẩm sau khi tải xong từ BE
  useEffect(() => {
    if (jadeDecoration.loading) inventoryStarted.current = true;
    if (
      inventoryStarted.current &&
      !jadeDecoration.loading &&
      !jadeDecoration.error &&
      !jadeDecoration.items.some(
        (item) => item.code === "BOILED_CHICKEN" && item.quantity > 0,
      )
    ) {
      setSelectedCodes((old) =>
        old.includes("BOILED_CHICKEN")
          ? old.filter((code) => code !== "BOILED_CHICKEN")
          : old,
      );
      setPlacedCodes((old) =>
        old.includes("BOILED_CHICKEN")
          ? old.filter((code) => code !== "BOILED_CHICKEN")
          : old,
      );
    }
  }, [jadeDecoration.items, jadeDecoration.loading, jadeDecoration.error]);

  const handleToggleCode = (code: string) => {
    setSelectedCodes((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    );
  };

  const handleClearAltar = () => {
    setSelectedCodes([]);
    setPlacedCodes([]);
    if (isLoggedIn && jadeDecoration.selected === "BOILED_CHICKEN") {
      void jadeDecoration.change("");
    }
  };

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
    if (tributeAttempt.current?.text !== tribute.trim()) {
      tributeAttempt.current = null;
    }
    onDraftChange?.(tribute, selectedCodes, tributeAttempt.current?.id);
  }, [tribute, submitted, selectedCodes, onDraftChange]);

  // Chỉ phát nhạc nền khi người dùng chủ động bấm nút "Bật nhạc"
  useEffect(() => {
    const audio = audioRef.current;
    return () => {
      audio?.pause();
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
      audio.volume = 0.25;
      await audio.play();
      setMusicPlaying(true);
    } catch {
      setMusicPlaying(false);
    }
  };

  const handleApplySuggestion = (text: string) => {
    if (isSubmitting) return;
    setConfirmingClearTribute(false);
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

  const completeTribute = React.useCallback(
    (cleanContent: string, codes: string[]) => {
      const now = new Date();
      setSubmitted(true);
      setSubmittedAt(now);
      setConfirmingClearTribute(false);
      if (codes.length > 0) {
        setPlacedCodes((old) => Array.from(new Set([...old, ...codes])));
      }
      // Kích hoạt thắp hương lòng & chuông ngân 3D
      setIncenseTrigger((prev) => prev + 1);

      const offeringLabel = formatAltarOfferingSummary(
        codes,
        OFFERING_NAME_BY_CODE,
      );
      const timeLabel = now.toLocaleTimeString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
      });

      setSessionPrayers((prayers) => [
        {
          id: crypto.randomUUID(),
          content: cleanContent,
          offeringLabel,
          timeLabel,
          persisted: isLoggedIn,
        },
        ...prayers,
      ]);
    },
    [isLoggedIn],
  );

  const originalTribute = useRef({
    text: initialContent.trim(),
    codes: initialCodes,
  });
  useEffect(() => {
    if (!resumedSave) return;
    let active = true;
    const finish = (saved: boolean) => {
      if (!active || !altarActive.current) return;
      setIsSubmitting(false);
      if (saved) {
        completeTribute(
          originalTribute.current.text,
          originalTribute.current.codes,
        );
      } else {
        setSaveError(
          "Chưa xác nhận được lời tri ân. Bạn có thể kiểm tra Góc của tôi hoặc thử lại.",
        );
      }
    };
    void resumedSave.then(finish, () => finish(false));
    return () => {
      active = false;
    };
  }, [resumedSave, completeTribute]);

  const handleCompleteOffering = async () => {
    const cleanContent = tribute.trim();
    if (
      !cleanContent ||
      isSubmitting ||
      offeringLock.current ||
      pendingSuggestion ||
      jadeDecoration.busy ||
      jadeDecoration.loading
    ) {
      return;
    }

    offeringLock.current = true;
    setIsSubmitting(true);
    setConfirmingClearTribute(false);
    setSaveError("");
    setItemError("");
    try {
      if (selectedCodes.includes("BOILED_CHICKEN")) {
        const owned = jadeDecoration.items.some(
          (item) => item.code === "BOILED_CHICKEN" && item.quantity > 0,
        );
        if (!owned || !(await jadeDecoration.change("BOILED_CHICKEN"))) {
          if (altarActive.current) {
            setItemError(
              "Chưa xác nhận được đĩa gà. Hãy kiểm tra kho hoặc bỏ chọn món này. Lời tri ân chưa được gửi.",
            );
          }
          return;
        }
      }
      if (!altarActive.current) return;
      const attempt = tributeAttempt.current ?? {
        text: cleanContent,
        id: crypto.randomUUID(),
      };
      tributeAttempt.current = attempt;
      onDraftChange?.(tribute, selectedCodes, attempt.id);
      const saved = await onSaveTribute(cleanContent, attempt.id);
      if (!altarActive.current) return;
      if (saved !== true) {
        if (isLoggedIn) {
          setSaveError(
            "Chưa xác nhận được lời tri ân. Nội dung vẫn được giữ trên màn hình này.",
          );
        }
        return;
      }
      completeTribute(cleanContent, selectedCodes);
    } catch {
      if (altarActive.current) {
        setSaveError(
          "Nghi thức chưa hoàn tất. Hãy kiểm tra kết nối và thử lại.",
        );
      }
    } finally {
      offeringLock.current = false;
      if (altarActive.current) setIsSubmitting(false);
    }
  };

  const handleResetForNewTribute = () => {
    setSubmitted(false);
    setSubmittedAt(null);
    setTribute("");
    setSaveError("");
    setItemError("");
    setConfirmingClearTribute(false);
  };

  const currentOfferingSummary = formatAltarOfferingSummary(
    placedCodes.length > 0 ? placedCodes : selectedCodes,
    OFFERING_NAME_BY_CODE,
  );

  const handleCopyTribute = async () => {
    if (!tribute.trim()) return;
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(
        formatAltarShareText({
          content: tribute,
          offeringLabel: currentOfferingSummary,
        }),
      );
      setCopyStatus("copied");
    } catch {
      setCopyStatus("error");
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopyStatus("idle");
      copyTimerRef.current = null;
    }, 2400);
  };

  const mergedPrayers = useMemo(
    () => mergeRecentAltarPrayers(sessionPrayers, savedTributes, 5),
    [sessionPrayers, savedTributes],
  );

  return (
    <div className="screen-shell">
      <audio ref={audioRef} src="/audio/somnium.mp3" loop preload="none" />

      <main className="page-container max-w-7xl mx-auto px-4 sm:px-6 py-4 sm:py-5 space-y-4">
        {/* Breadcrumb & Real Status Pill */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-muted">
          <nav aria-label="Đường dẫn" className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              className="hover:text-accent cursor-pointer transition-colors"
            >
              Trải nghiệm
            </button>
            <span aria-hidden="true">/</span>
            <span className="text-accent font-semibold">
              Không gian gia tiên
            </span>
          </nav>

          <div className="inline-flex items-center gap-2 self-start sm:self-auto rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink tabular-nums">
            <span
              className="w-1.5 h-1.5 rounded-full bg-accent"
              aria-hidden="true"
            />
            <span>
              {selectedCodes.length > 0
                ? `Đang chọn ${selectedCodes.length}/${ALL_OFFERINGS.length} lễ vật`
                : "Bàn thờ thanh tịnh"}
            </span>
          </div>
        </div>

        {/* Page Header */}
        <header className="space-y-1">
          <h1
            tabIndex={-1}
            className="altar-page-title font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink"
          >
            Không gian gia tiên
          </h1>
          <p className="text-sm text-muted leading-relaxed">
            Một khoảng lặng để thắp nén tâm hương, hướng về nguồn cội và gửi lời
            biết ơn.
          </p>
        </header>

        {/* Desktop 2-column layout: 3D Altar (left) | Offering & Tribute (right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
          {/* Left Column: 3D Altar Scene */}
          <section
            aria-label="Cảnh bàn thờ 3D tương tác"
            className="lg:col-span-7 xl:col-span-8 w-full flex flex-col lg:sticky lg:top-20 z-10"
          >
            <div className="h-[380px] sm:h-[440px] lg:h-[510px] xl:h-[540px] w-full">
              <SceneErrorBoundary title="Không gian bàn thờ 3D tạm gián đoạn">
                <Suspense
                  fallback={
                    <div
                      role="status"
                      className="altar-panel flex h-full min-h-[360px] flex-col items-center justify-center p-10 text-center"
                    >
                      <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
                      <p className="text-sm font-medium text-muted">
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

          {/* Right Column: Optional Offerings + Tribute Form */}
          <section
            aria-label="Bảng thao tác dâng lễ gia tiên"
            className="lg:col-span-5 xl:col-span-4 flex flex-col gap-3.5 w-full"
          >
            <JadeDecorationControl
              state={{
                ...jadeDecoration,
                busy: jadeDecoration.busy || isSubmitting,
              }}
              selectedCodes={selectedCodes}
              onToggleCode={handleToggleCode}
              placedCodes={placedCodes}
              onClearPlaced={handleClearAltar}
              isLoggedIn={isLoggedIn}
              onGoToShop={onGoToMembership}
            />

            {!submitted ? (
              <div className="altar-panel space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-line/70 pb-2">
                  <label
                    htmlFor="tribute-input"
                    className="flex items-center gap-1.5 font-display text-sm font-semibold text-ink"
                  >
                    <Heart
                      className="w-4 h-4 text-accent"
                      aria-hidden="true"
                    />
                    <span>Lời tri ân của bạn</span>
                  </label>
                  <span
                    id="tribute-count"
                    className="text-xs tabular-nums text-muted"
                  >
                    {tribute.length}/1000
                  </span>
                </div>

                {/* Quick Suggestions */}
                <div className="space-y-1.5">
                  <span className="block text-[11px] font-medium text-muted">
                    Gợi ý viết nhanh
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ANCESTOR_TRIBUTE_SUGGESTIONS.map((sugg) => (
                      <button
                        key={sugg.label}
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => handleApplySuggestion(sugg.text)}
                        className="altar-suggestion-chip"
                      >
                        {sugg.label}
                      </button>
                    ))}
                  </div>

                  {pendingSuggestion && (
                    <div
                      role="alert"
                      className="mt-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs text-amber-950 dark:text-amber-200 space-y-2"
                    >
                      <div className="flex items-start gap-2">
                        <AlertCircle
                          className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5"
                          aria-hidden="true"
                        />
                        <div className="space-y-1">
                          <p className="font-medium">
                            Bạn có muốn thay lời đang viết bằng lời gợi ý này?
                          </p>
                          <p className="text-sm leading-relaxed italic">
                            “{pendingSuggestion}”
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setPendingSuggestion(null);
                            tributeInput.current?.focus();
                          }}
                          className="tltl-btn-secondary min-h-9 px-3 text-xs"
                        >
                          Giữ lời đang viết
                        </button>
                        <button
                          type="button"
                          onClick={confirmApplySuggestion}
                          className="tltl-btn-primary min-h-9 px-3 text-xs"
                        >
                          Dùng lời gợi ý
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <textarea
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
                    setConfirmingClearTribute(false);
                  }}
                  aria-label="Lời tri ân của bạn"
                  maxLength={1000}
                  placeholder="Viết điều bạn muốn gửi đến ông bà, tổ tiên…"
                  className="altar-textarea"
                />

                {tribute.trim() && !isSubmitting && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
                      <span>Bản nháp giữ tạm khi chuyển màn trong ứng dụng.</span>
                      {!confirmingClearTribute && (
                        <button
                          type="button"
                          onClick={() => setConfirmingClearTribute(true)}
                          className="inline-flex min-h-9 items-center gap-1 rounded-full px-2 font-medium text-muted hover:text-accent hover:bg-accent/5 cursor-pointer transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Xóa nội dung</span>
                        </button>
                      )}
                    </div>

                    {confirmingClearTribute && (
                      <div
                        role="alert"
                        className="rounded-xl border border-accent/30 bg-accent/5 p-3 text-xs text-ink space-y-2"
                      >
                        <p>
                          Xóa lời tri ân đang viết? Lễ vật đã chọn vẫn được giữ
                          nguyên.
                        </p>
                        <div className="flex flex-wrap justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmingClearTribute(false)}
                            className="tltl-btn-secondary min-h-9 px-3 text-xs"
                          >
                            Giữ lời đang viết
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (offeringLock.current) return;
                              setTribute("");
                              setPendingSuggestion(null);
                              setConfirmingClearTribute(false);
                              setSaveError("");
                              tributeInput.current?.focus();
                            }}
                            className="tltl-btn-primary min-h-9 px-3 text-xs"
                          >
                            Xác nhận xóa
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <SchoolSupportNotice text={tribute} />

                {saveError && (
                  <p
                    role="alert"
                    className="flex items-center gap-1.5 text-xs font-medium text-danger"
                  >
                    <AlertCircle
                      className="w-3.5 h-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{saveError}</span>
                  </p>
                )}

                {itemError && (
                  <p
                    role="alert"
                    className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-300"
                  >
                    <AlertCircle
                      className="w-3.5 h-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{itemError}</span>
                  </p>
                )}

                <p
                  id="tribute-next-step"
                  role="status"
                  className="text-xs leading-relaxed text-muted"
                >
                  {isSubmitting && slowSubmission
                    ? "Đang chờ máy chủ xác nhận. Bạn không cần bấm gửi lại."
                    : isSubmitting
                      ? "Đang thực hiện nghi thức, bạn vui lòng chờ."
                      : pendingSuggestion
                        ? "Hãy chọn giữ lời đang viết hoặc dùng lời gợi ý."
                        : jadeDecoration.loading || jadeDecoration.busy
                          ? "Đang cập nhật lễ vật…"
                          : !tribute.trim()
                            ? "Viết lời tri ân hoặc chọn gợi ý phía trên để bắt đầu. Lễ vật 3D là phần chọn thêm tự nguyện."
                            : selectedCodes.length > 0
                              ? `Sẵn sàng thắp hương cùng ${selectedCodes.length} lễ vật đã chọn.`
                              : "Sẵn sàng thắp nén tâm hương thanh tịnh và gửi lời tri ân."}
                </p>

                <button
                  type="button"
                  onClick={() => void handleCompleteOffering()}
                  aria-describedby="tribute-next-step"
                  aria-busy={isSubmitting}
                  disabled={
                    !tribute.trim() ||
                    Boolean(pendingSuggestion) ||
                    isSubmitting ||
                    jadeDecoration.loading ||
                    jadeDecoration.busy
                  }
                  className="tltl-btn-primary w-full min-h-12 text-sm disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {isSubmitting ? (
                    <>
                      <span className="w-4 h-4 rounded-full border-2 border-white border-t-transparent animate-spin" />
                      <span>Đang dâng lễ & gửi lời tri ân…</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {isLoggedIn
                          ? selectedCodes.length > 0
                            ? "Dâng lễ và gửi lời tri ân"
                            : "Thắp hương & gửi lời tri ân"
                          : "Đăng nhập để lưu lời tri ân"}
                      </span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="altar-summary-card space-y-4">
                <div className="flex items-center gap-2.5 border-b border-line pb-3">
                  <div className="w-9 h-9 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                    <CheckCircle2
                      className="w-5 h-5 text-emerald-600 dark:text-emerald-400"
                      aria-hidden="true"
                    />
                  </div>
                  <div>
                    <h2 className="font-display font-semibold text-base text-ink">
                      Đã thắp hương & gửi lời tri ân
                    </h2>
                    <p className="text-xs text-muted">
                      Hương thơm đã tỏa, lòng thành đã gửi trao
                    </p>
                  </div>
                </div>

                <div className="rounded-xl border border-line bg-surface/80 px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                  <span className="text-muted">Nghi lễ:</span>
                  <span className="font-semibold text-ink">
                    {currentOfferingSummary}
                  </span>
                </div>

                <div className="rounded-xl border border-line bg-surface/90 p-3.5 space-y-2">
                  <p className="text-sm text-ink leading-relaxed font-serif italic whitespace-pre-wrap [overflow-wrap:anywhere]">
                    “{tribute}”
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-line/60 text-[11px] text-muted">
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      <span>
                        {(submittedAt ?? new Date()).toLocaleTimeString(
                          "vi-VN",
                          {
                            hour: "2-digit",
                            minute: "2-digit",
                          },
                        )}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                      <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {isLoggedIn
                          ? "Đã lưu vào tài khoản"
                          : "Ghi nhận trong phiên này"}
                      </span>
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  {isLoggedIn && onGoToDiary && (
                    <button
                      type="button"
                      onClick={onGoToDiary}
                      className="tltl-btn-primary w-full min-h-11 text-sm"
                    >
                      <span>Xem trong Góc của tôi</span>
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => void handleCopyTribute()}
                      className="tltl-btn-secondary min-h-10 text-xs"
                    >
                      {copyStatus === "copied" ? (
                        <Check
                          className="w-3.5 h-3.5 text-emerald-600"
                          aria-hidden="true"
                        />
                      ) : (
                        <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>
                        {copyStatus === "copied"
                          ? "Đã chép lời tri ân"
                          : copyStatus === "error"
                            ? "Không chép được"
                            : "Chép lời tri ân"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleResetForNewTribute}
                      className="tltl-btn-secondary min-h-10 text-xs"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Gửi lời khác</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Recent Tributes (Merged Session + Saved Account Wishes) */}
        {mergedPrayers.length > 0 && (
          <section
            aria-labelledby="recent-prayers-title"
            className="altar-panel space-y-3.5 mt-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-accent" aria-hidden="true" />
                <h2
                  id="recent-prayers-title"
                  className="font-display text-base font-semibold text-ink"
                >
                  Lời tri ân gần đây
                </h2>
              </div>

              {isLoggedIn && onGoToDiary && (
                <button
                  type="button"
                  onClick={onGoToDiary}
                  className="tltl-btn-ghost h-auto min-h-0 px-0 py-1 text-xs font-semibold text-accent"
                >
                  <span>Xem tất cả trong Góc của tôi</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {mergedPrayers.map((prayer) => (
                <li key={prayer.id} className="altar-history-item space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
                    <span className="font-semibold text-accent truncate">
                      {prayer.offeringLabel}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {prayer.timeLabel}
                    </span>
                  </div>
                  <p className="whitespace-pre-wrap text-xs sm:text-sm leading-relaxed font-serif italic text-ink/90">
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

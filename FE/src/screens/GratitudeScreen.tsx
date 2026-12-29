import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Feather,
  Flame,
  Flower2,
  Lightbulb,
  Lock,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { SchoolSupportNotice } from "../components/SchoolSupportNotice";
import {
  GRATITUDE_MAX_CHARS,
  GRATITUDE_PROMPTS,
  getGratitudeLampCaption,
} from "../data/gratitudeData";
import "@/src/styles/GratitudeScreen.css";

interface GratitudeScreenProps {
  onBackToExperience: () => void;
  onBackToHome: () => void;
  onGoToDiary?: () => void;
  onGoToAncestorAltar?: () => void;
  onGoToCulture?: () => void;
  user?: { name: string; email: string } | null;
  savedGratitudeCount?: number;
  onSaveGratitude?: (content: string, requestId: string) => boolean | Promise<boolean>;
  initialContent?: string;
  initialSaveMode?: boolean;
  initialRequestId?: string;
  onDraftChange?: (content: string | null, saveMode: boolean, requestId?: string) => void;
}

export const GratitudeScreen: React.FC<GratitudeScreenProps> = ({
  onBackToExperience,
  onBackToHome,
  onGoToDiary,
  onGoToAncestorAltar,
  onGoToCulture,
  user,
  savedGratitudeCount = 0,
  onSaveGratitude,
  initialContent = "",
  initialSaveMode = false,
  initialRequestId,
  onDraftChange,
}) => {
  const [content, setContent] = useState(initialContent);
  const [releasedHadText, setReleasedHadText] = useState(false);
  const [lastSavedText, setLastSavedText] = useState("");
  const [sendMode, setSendMode] = useState<"ephemeral" | "save">(
    initialSaveMode ? "save" : "ephemeral",
  );
  const [isLampLit, setIsLampLit] = useState(false);
  const [showPrompts, setShowPrompts] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [releaseStatus, setReleaseStatus] = useState<"idle" | "releasing" | "released">("idle");
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [saveError, setSaveError] = useState("");

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const submitLockRef = useRef(false);
  const mountedRef = useRef(false);
  const releaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveAttemptRef = useRef<{ requestId: string; content: string } | null>(
    initialRequestId && initialContent.trim()
      ? { requestId: initialRequestId, content: initialContent.trim() }
      : null,
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (releaseTimerRef.current !== null) {
        clearTimeout(releaseTimerRef.current);
      }
    };
  }, []);

  useLayoutEffect(() => {
    const keepDraft =
      sendMode === "save" && !saveSuccess && releaseStatus === "idle" && Boolean(content.trim());
    const prior = saveAttemptRef.current;
    const same = prior && prior.content === content.trim();
    onDraftChange?.(keepDraft ? content : null, sendMode === "save", same ? prior.requestId : undefined);
  }, [content, sendMode, saveSuccess, releaseStatus, onDraftChange]);

  const hasUnsavedDraft =
    sendMode === "save" && !saveSuccess && releaseStatus === "idle" && Boolean(content.trim());

  useEffect(() => {
    if (!hasUnsavedDraft) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasUnsavedDraft]);

  const handleChangeSendMode = (nextMode: "ephemeral" | "save") => {
    if (submitLockRef.current || isSubmitting) return;
    setSendMode(nextMode);
    setSaveError("");
    if (nextMode === "save") {
      setReleaseStatus("idle");
    } else {
      setSaveSuccess(false);
    }
  };

  const handleClear = () => {
    if (submitLockRef.current || isSubmitting) return;
    if (
      content.trim() &&
      !window.confirm("Xóa toàn bộ lời đang viết? Bạn không thể hoàn tác thao tác này.")
    ) {
      textareaRef.current?.focus();
      return;
    }
    saveAttemptRef.current = null;
    setContent("");
    setSaveSuccess(false);
    setSaveError("");
    setLastSavedText("");
    setReleaseStatus("idle");
    textareaRef.current?.focus();
  };

  const handleWriteAnother = () => {
    if (submitLockRef.current || isSubmitting) return;
    saveAttemptRef.current = null;
    setContent("");
    setSaveSuccess(false);
    setSaveError("");
    setLastSavedText("");
    setReleaseStatus("idle");
    textareaRef.current?.focus();
  };

  const handleApplyPrompt = (promptText: string) => {
    if (submitLockRef.current || isSubmitting) return;
    const next = content.trim()
      ? `${content}${content.endsWith("\n") ? "" : "\n"}${promptText}`
      : promptText;
    if (next.length > GRATITUDE_MAX_CHARS) {
      setSaveError(`Thêm gợi ý sẽ vượt quá ${GRATITUDE_MAX_CHARS} ký tự.`);
      return;
    }
    setContent(next);
    setSaveSuccess(false);
    setSaveError("");
    setReleaseStatus("idle");
    textareaRef.current?.focus();
  };

  const handleSendOrSave = async () => {
    if (submitLockRef.current || releaseTimerRef.current !== null) return;
    setSaveError("");

    if (sendMode === "save") {
      if (saveSuccess) return;
      const cleanContent = content.trim();
      if (!cleanContent) {
        setSaveError("Bạn hãy viết vài dòng tri ân trước khi lưu.");
        return;
      }
      if (cleanContent.length > GRATITUDE_MAX_CHARS) {
        setSaveError(`Lời tri ân tối đa ${GRATITUDE_MAX_CHARS} ký tự.`);
        return;
      }
      if (!onSaveGratitude) {
        setSaveError("Chức năng lưu chưa sẵn sàng trong phiên này.");
        return;
      }

      submitLockRef.current = true;
      setIsSubmitting(true);

      try {
        let attempt = saveAttemptRef.current;
        if (!attempt || attempt.content !== cleanContent) {
          attempt = {
            requestId: crypto.randomUUID(),
            content: cleanContent,
          };
          saveAttemptRef.current = attempt;
          onDraftChange?.(content, true, attempt.requestId);
        }

        const saved = (await onSaveGratitude(attempt.content, attempt.requestId)) === true;
        if (!mountedRef.current) return;

        if (saved) {
          setLastSavedText(attempt.content);
          setSaveSuccess(true);
          setIsLampLit(true);
        } else if (user) {
          setSaveError("Chưa xác nhận được việc lưu lời tri ân. Bạn hãy thử lại.");
        }
      } catch {
        if (mountedRef.current) {
          setSaveError("Chưa nhận được xác nhận từ máy chủ. Nội dung vẫn ở đây để bạn thử lại.");
        }
      } finally {
        submitLockRef.current = false;
        if (mountedRef.current) {
          setIsSubmitting(false);
        }
      }
      return;
    }

    submitLockRef.current = true;
    setSaveSuccess(false);
    setIsSubmitting(true);
    setReleaseStatus("releasing");

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const hadText = Boolean(content.trim());

    releaseTimerRef.current = setTimeout(() => {
      releaseTimerRef.current = null;
      submitLockRef.current = false;
      if (!mountedRef.current) return;
      setReleasedHadText(hadText);
      setContent("");
      setIsSubmitting(false);
      setReleaseStatus("released");
      setIsLampLit(true);
    }, reducedMotion ? 200 : 950);
  };

  const completedState = saveSuccess || releaseStatus === "released";

  return (
    <div className="screen-shell">
      <main className="page-container max-w-6xl py-5 sm:py-6 space-y-5">
        {/* Header gọn đồng bộ Màn 1–4 */}
        <header className="space-y-2">
          <nav aria-label="Đường dẫn" className="flex items-center gap-2 text-xs text-muted">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onBackToExperience}
              className="hover:text-accent transition-colors cursor-pointer"
            >
              Trải nghiệm
            </button>
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="font-semibold text-accent">
              Một lời biết ơn
            </span>
          </nav>

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="space-y-1">
              <h1
                tabIndex={-1}
                className="gratitude-page-title font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink"
              >
                Một nén hương lòng
              </h1>
              <p className="max-w-2xl text-xs sm:text-sm leading-relaxed text-muted">
                Dành một nhịp thở chậm để nhớ về cội nguồn, tri ân cha mẹ, tiền
                nhân và những người đã nâng đỡ bạn trên chặng đường đã qua.
              </p>
            </div>

            {user && savedGratitudeCount > 0 && onGoToDiary && (
              <button
                type="button"
                onClick={onGoToDiary}
                className="inline-flex min-h-10 items-center gap-2 rounded-full border border-line bg-surface px-3.5 text-xs font-semibold text-ink transition-colors hover:border-accent hover:text-accent cursor-pointer"
              >
                <BookOpen className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                <span>Đã lưu {savedGratitudeCount} lời tri ân · Góc của tôi</span>
              </button>
            )}
          </div>
        </header>

        {/* Bố cục đồng nhất với Màn 4: Form trái (7) · Tâm đăng phải (5) */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8 items-start pb-6">
          {/* Cột trái: Soạn lời tri ân & chọn hình thức */}
          <div className="lg:col-span-7">
            <div className="gratitude-parchment-box space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="gratitude-content"
                  className="font-display text-base sm:text-lg font-semibold text-ink"
                >
                  Lời tri ân hôm nay
                </label>

                <button
                  type="button"
                  aria-expanded={showPrompts}
                  aria-controls="gratitude-prompts-panel"
                  onClick={() => setShowPrompts((v) => !v)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-accent transition-colors hover:bg-accent/6 cursor-pointer"
                >
                  <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{showPrompts ? "Ẩn gợi ý" : "Xem gợi ý"}</span>
                </button>
              </div>

              <div
                id="gratitude-prompts-panel"
                hidden={!showPrompts}
                className="space-y-2 rounded-xl border border-line bg-surface-soft/45 p-3.5"
              >
                <p className="text-xs font-medium text-muted">
                  Chọn nhanh một gợi ý mở lời để bắt đầu nhẹ nhàng:
                </p>
                <div className="flex flex-wrap gap-2">
                  {GRATITUDE_PROMPTS.map((prompt) => (
                    <button
                      key={prompt.id}
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => handleApplyPrompt(prompt.text)}
                      className="inline-flex min-h-10 items-center rounded-full border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-50 cursor-pointer"
                    >
                      {prompt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <textarea
                  id="gratitude-content"
                  ref={textareaRef}
                  rows={5}
                  value={content}
                  maxLength={GRATITUDE_MAX_CHARS}
                  disabled={isSubmitting}
                  onChange={(event) => {
                    setContent(event.target.value);
                    setSaveSuccess(false);
                    setSaveError("");
                    setReleaseStatus("idle");
                  }}
                  placeholder="Viết đôi dòng nhắn gửi lòng biết ơn đến gia đình, người thương hoặc tiền nhân… (Có thể để trống nếu chọn gửi vào tĩnh lặng)"
                  className="gratitude-textarea"
                />

                <SchoolSupportNotice text={content} />

                <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted">
                  <span className="font-mono tabular-nums">
                    {content.length}/{GRATITUDE_MAX_CHARS} ký tự
                  </span>

                  <button
                    type="button"
                    onClick={handleClear}
                    disabled={isSubmitting || !content}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-muted transition-colors hover:text-accent disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Xóa nội dung</span>
                  </button>
                </div>
              </div>

              {/* Chọn hình thức gửi gắm */}
              <fieldset disabled={isSubmitting} className="space-y-3 border-t border-line pt-4">
                <legend className="font-display text-base font-semibold text-ink">
                  Hình thức gửi gắm
                </legend>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label
                    className={`gratitude-mode-card ${
                      sendMode === "ephemeral" ? "gratitude-mode-card--active" : ""
                    }`}
                  >
                    <input
                      type="radio"
                      name="gratitude-send-mode"
                      value="ephemeral"
                      checked={sendMode === "ephemeral"}
                      onChange={() => handleChangeSendMode("ephemeral")}
                      className="sr-only"
                    />
                    <div className="gratitude-mode-icon">
                      <Feather className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-semibold text-ink">
                          Gửi vào tĩnh lặng
                        </span>
                        <span
                          className={`gratitude-mode-radio ${
                            sendMode === "ephemeral" ? "gratitude-mode-radio--active" : ""
                          }`}
                        />
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted">
                        Thắp nén hương lòng và buông nhẹ. Không lưu lại lịch sử trong tài khoản.
                      </p>
                    </div>
                  </label>

                  <label
                    className={`gratitude-mode-card ${
                      sendMode === "save" ? "gratitude-mode-card--active" : ""
                    }`}
                  >
                    <input
                      type="radio"
                      name="gratitude-send-mode"
                      value="save"
                      checked={sendMode === "save"}
                      onChange={() => handleChangeSendMode("save")}
                      className="sr-only"
                    />
                    <div className="gratitude-mode-icon">
                      <Lock className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-sm font-semibold text-ink">
                          Lưu giữ riêng tư
                        </span>
                        <span
                          className={`gratitude-mode-radio ${
                            sendMode === "save" ? "gratitude-mode-radio--active" : ""
                          }`}
                        />
                      </div>
                      <p className="mt-1 text-xs leading-relaxed text-muted">
                        {user
                          ? `Lưu vào Góc của tôi (${user.name}) để đọc lại bất cứ lúc nào.`
                          : "Đăng nhập để lưu vào sổ tay cá nhân tại Góc của tôi."}
                      </p>
                    </div>
                  </label>
                </div>
              </fieldset>

              {/* Trạng thái đang gửi */}
              {releaseStatus === "releasing" && (
                <div
                  role="status"
                  className="flex items-center gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-sm text-ink"
                >
                  <Sparkles className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden="true" />
                  <span>Nén hương lòng đang được gửi đi trong tĩnh lặng…</span>
                </div>
              )}

              {/* Hoàn tất: gửi vào tĩnh lặng (giữ ổn định, không tự tắt sau 6s) */}
              {releaseStatus === "released" && (
                <div role="status" className="gratitude-status-card space-y-3">
                  <div className="flex items-start gap-3">
                    <CheckCircle2
                      className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-300"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-semibold text-ink">
                        Nén hương lòng đã được gửi đi an hòa
                      </p>
                      <p className="mt-1 text-xs sm:text-sm leading-relaxed text-muted">
                        {releasedHadText
                          ? "Lời tri ân chân thành đã được gửi đi nhẹ nhàng. Chúc lòng bạn luôn an lành và vững vàng."
                          : "Một khoảng lặng thành kính vừa được thắp sáng. Chúc bình an luôn hiện diện bên bạn và người thân."}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5 pl-8">
                    <button
                      type="button"
                      onClick={handleWriteAnother}
                      className="tltl-btn-secondary"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>Viết thêm lời tri ân</span>
                    </button>
                    <button
                      type="button"
                      onClick={onBackToHome}
                      className="tltl-btn-ghost"
                    >
                      Trở về Trang chủ
                    </button>
                  </div>
                </div>
              )}

              {/* Hoàn tất: đã lưu riêng tư */}
              {saveSuccess && (
                <div role="status" className="gratitude-status-card space-y-3.5">
                  <div className="flex items-start gap-3">
                    <CheckCircle2
                      className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 dark:text-emerald-300"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-semibold text-ink">Đã lưu vào Góc của tôi</p>
                      <p className="mt-0.5 text-xs sm:text-sm text-muted">
                        Bạn có thể xem lại, đánh dấu hoặc xóa bất cứ lúc nào tại mục{" "}
                        <strong className="text-ink">Điều ước & Lời tri ân</strong>.
                      </p>
                    </div>
                  </div>

                  {lastSavedText && (
                    <blockquote className="gratitude-saved-quote ml-8">
                      “{lastSavedText}”
                    </blockquote>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5 pl-8">
                    {onGoToDiary && (
                      <button
                        type="button"
                        onClick={onGoToDiary}
                        className="tltl-btn-primary"
                      >
                        <BookOpen className="h-4 w-4" aria-hidden="true" />
                        <span>Xem trong Góc của tôi</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleWriteAnother}
                      className="tltl-btn-secondary"
                    >
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>Viết lời khác</span>
                    </button>
                    <button
                      type="button"
                      onClick={onBackToHome}
                      className="tltl-btn-ghost"
                    >
                      Trở về Trang chủ
                    </button>
                  </div>
                </div>
              )}

              {saveError && (
                <p role="alert" className="text-sm font-medium text-danger">
                  {saveError}
                </p>
              )}

              {/* Hàng nút hành động chính */}
              {!completedState && (
                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-3 border-t border-line pt-4">
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={onBackToExperience}
                    className="tltl-btn-secondary"
                  >
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    <span>Quay lại Trải nghiệm</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleSendOrSave()}
                    disabled={isSubmitting || (sendMode === "save" && !content.trim())}
                    className="tltl-btn-primary disabled:opacity-55 disabled:cursor-not-allowed"
                  >
                    <Flame className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {isSubmitting
                        ? sendMode === "save"
                          ? "Đang lưu…"
                          : "Đang gửi…"
                        : sendMode === "ephemeral"
                          ? "Thắp hương & Buông thư"
                          : user
                            ? "Lưu vào Góc của tôi"
                            : "Đăng nhập để lưu"}
                    </span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Cột phải: Thẻ tâm đăng ấm cúng (ảnh tĩnh vật 16:9 không cắt đầu) & câu ca dao */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24 space-y-4">
            <div className={`gratitude-lamp-card ${isLampLit ? "gratitude-lamp-card--lit" : ""}`}>
              <div className="gratitude-lamp-media">
                <img
                  src="/images/gratitude-tam-dang.jpg"
                  alt="Chén trà ấm, nén hương trầm và ngọn đèn dầu bên cửa sổ gỗ"
                  className="h-full w-full object-cover transition-all duration-700"
                  style={{
                    filter: isLampLit
                      ? "brightness(1.06) saturate(1.08)"
                      : "brightness(0.88)",
                  }}
                />
                {isLampLit && <div className="gratitude-lamp-halo" aria-hidden="true" />}
                <div className="gratitude-lamp-scrim" aria-hidden="true" />
                <span className="gratitude-lamp-caption">
                  {getGratitudeLampCaption(isLampLit)}
                </span>
              </div>

              <div className="space-y-4 p-5 sm:p-6">
                <div className="flex items-start gap-3">
                  <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/25 bg-accent/10 text-accent">
                    <Flower2 className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div>
                    <h2 className="font-display text-lg font-semibold text-ink">
                      Không gian tưởng niệm an lành
                    </h2>
                    <p className="mt-1 text-sm leading-relaxed text-muted">
                      Một khoảnh khắc tĩnh tại để thắp sáng ngọn đèn nhỏ cho sự
                      bình an nội tại. Không ràng buộc nghi thức, chỉ hướng về
                      lòng thành.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  aria-pressed={isLampLit}
                  onClick={() => setIsLampLit((prev) => !prev)}
                  className="tltl-btn-secondary w-full"
                >
                  <Flame
                    className={`h-4 w-4 ${isLampLit ? "text-accent fill-current" : "text-accent"}`}
                    aria-hidden="true"
                  />
                  <span>
                    {isLampLit ? "Tâm đăng đang tỏa sáng · Chạm để tắt" : "Thắp sáng ngọn tâm đăng"}
                  </span>
                </button>
              </div>
            </div>

            <div className="gratitude-quote-box space-y-3">
              <blockquote className="border-l-2 border-accent/60 pl-3.5">
                <p className="font-display text-sm sm:text-base italic leading-relaxed text-ink">
                  “Cây có gốc mới nở cành xanh ngọn, nước có nguồn mới biển rộng sông sâu.”
                </p>
                <footer className="mt-1 text-xs text-muted">
                  Tục ngữ Việt Nam về cội nguồn và đạo nghĩa
                </footer>
              </blockquote>

              {(onGoToAncestorAltar || onGoToCulture) && (
                <div className="flex flex-col gap-1.5 border-t border-line pt-3">
                  {onGoToAncestorAltar && (
                    <button
                      type="button"
                      onClick={onGoToAncestorAltar}
                      className="tltl-btn-ghost text-left"
                    >
                      <Flower2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ghé Không gian gia tiên & Tưởng niệm</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                  {onGoToCulture && (
                    <button
                      type="button"
                      onClick={onGoToCulture}
                      className="tltl-btn-ghost text-left"
                    >
                      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tìm hiểu đạo hiếu trong văn hóa Việt</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>

        {/* Ghi chú tôn trọng riêng tư */}
        <footer className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 text-xs leading-relaxed text-muted">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400"
            aria-hidden="true"
          />
          <div>
            <span className="mb-0.5 block font-semibold text-ink">
              Không gian tôn trọng sự tĩnh lặng & quyền riêng tư
            </span>
            Mọi tương tác mang ý nghĩa biểu tượng văn hóa và tự soi chiếu. Khi
            chọn gửi vào tĩnh lặng, lời viết không được lưu lại; khi chọn lưu
            giữ, nội dung được bảo vệ riêng trong tài khoản của bạn.
          </div>
        </footer>
      </main>
    </div>
  );
};

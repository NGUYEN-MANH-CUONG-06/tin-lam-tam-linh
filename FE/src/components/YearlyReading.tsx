import { useEffect, useRef, useState } from "react";
import {
  Calendar,
  Check,
  Copy,
  Crown,
  History,
  Info,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import {
  formatHoroscopeDate,
  formatYearlyReadingShareText,
  getQuickYears,
  isYearlyQuotaExhausted,
  type YearlyReadingItem,
  type YearlyUsageSnapshot,
} from "../data/horoscopeScreenData";

interface YearlyReadingProps {
  canGenerate: boolean;
  usage: YearlyUsageSnapshot;
  onGoToMembership?: () => void;
}

export function YearlyReading({
  canGenerate,
  usage,
  onGoToMembership,
}: YearlyReadingProps) {
  const todayIso = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const currentYear = Number(
    new Intl.DateTimeFormat("en", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
    }).format(new Date()),
  );
  const quickYears = getQuickYears(currentYear);

  const [birthDate, setBirthDate] = useState("");
  const [year, setYear] = useState(currentYear);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [submitMessage, setSubmitMessage] = useState("");
  const [readings, setReadings] = useState<YearlyReadingItem[]>([]);
  const [selectedReadingId, setSelectedReadingId] = useState<string | null>(
    null,
  );
  const [currentUsage, setCurrentUsage] = useState<YearlyUsageSnapshot>(usage);
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "error">(
    "idle",
  );
  const submitLockRef = useRef(false);
  const copyTimerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => setCurrentUsage(usage), [usage]);

  useEffect(() => {
    let active = true;
    setLoadingHistory(true);
    setHistoryError("");

    void apiRequest<{ items: YearlyReadingItem[] }>("/horoscope/yearly")
      .then((result) => {
        if (!active) return;
        const items = Array.isArray(result?.items) ? result.items : [];
        setReadings(items);
        setSelectedReadingId((prev) =>
          prev && items.some((item) => item.id === prev)
            ? prev
            : items[0]?.id || null,
        );
        setHistoryLoaded(true);
      })
      .catch((error) => {
        if (!active) return;
        setHistoryError(
          error instanceof Error
            ? error.message
            : "Chưa tải được bản chiêm nghiệm đã lưu.",
        );
      })
      .finally(() => {
        if (active) setLoadingHistory(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const refreshUsage = async () => {
    try {
      const result = await apiRequest<{ aiUsage: YearlyUsageSnapshot }>(
        "/membership/status",
      );
      if (mountedRef.current && result?.aiUsage) {
        setCurrentUsage(result.aiUsage);
      }
    } catch {
      // Giữ hạn mức gần nhất từ máy chủ nếu làm mới bị gián đoạn.
    }
  };

  const load = async () => {
    if (busy || loadingHistory) return;

    setLoadingHistory(true);
    setHistoryError("");

    try {
      const result = await apiRequest<{ items: YearlyReadingItem[] }>(
        "/horoscope/yearly",
      );
      if (!mountedRef.current) return;
      const items = Array.isArray(result?.items) ? result.items : [];
      setReadings(items);
      setSelectedReadingId((prev) =>
        prev && items.some((item) => item.id === prev)
          ? prev
          : items[0]?.id || null,
      );
      setHistoryLoaded(true);
    } catch (error) {
      if (!mountedRef.current) return;
      setHistoryError(
        error instanceof Error
          ? error.message
          : "Chưa tải được diễn giải đã lưu.",
      );
    } finally {
      if (mountedRef.current) setLoadingHistory(false);
    }
  };

  const generate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!canGenerate) {
      setSubmitMessage(
        "Bạn cần hội viên đang hoạt động để tạo diễn giải mới. Các bản đã lưu vẫn có thể đọc lại.",
      );
      return;
    }
    if (isYearlyQuotaExhausted(currentUsage)) {
      const nextTime = formatHoroscopeDate(currentUsage.nextUsableAt, true);
      setSubmitMessage(
        nextTime
          ? `Bạn đã dùng hết hạn mức AI 24 giờ. Dự kiến tạo tiếp từ ${nextTime}.`
          : "Bạn đã dùng hết hạn mức AI trong 24 giờ qua. Hãy đọc lại các bản đã lưu.",
      );
      return;
    }
    if (busy || loadingHistory || submitLockRef.current) return;

    submitLockRef.current = true;
    setBusy(true);
    setSubmitMessage("");

    try {
      const result = await apiRequest<YearlyReadingItem>("/horoscope/yearly", {
        method: "POST",
        body: JSON.stringify({ birthDate, year, consent }),
      });
      if (!mountedRef.current) return;
      setReadings((items) => [
        result,
        ...items.filter((item) => item.id !== result.id),
      ]);
      setSelectedReadingId(result.id);
      setHistoryLoaded(true);
      await refreshUsage();
    } catch (error) {
      if (!mountedRef.current) return;
      setSubmitMessage(
        error instanceof Error ? error.message : "Chưa tạo được diễn giải.",
      );
      await refreshUsage();
    } finally {
      submitLockRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  };

  const activeReading =
    readings.find((item) => item.id === selectedReadingId) ||
    readings[0] ||
    null;

  const handleCopyReading = async () => {
    if (!activeReading) return;
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard unavailable");
      }
      await navigator.clipboard.writeText(
        formatYearlyReadingShareText(activeReading),
      );
      if (mountedRef.current) setCopyStatus("copied");
    } catch {
      if (mountedRef.current) setCopyStatus("error");
    }
    copyTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setCopyStatus("idle");
      copyTimerRef.current = null;
    }, 2400);
  };

  const quotaExhausted = isYearlyQuotaExhausted(currentUsage);
  const nextUsableLabel = formatHoroscopeDate(currentUsage.nextUsableAt, true);
  const remainingPercent =
    currentUsage.successfulLimit > 0
      ? Math.max(
          0,
          Math.min(
            100,
            Math.round(
              (currentUsage.successfulRemaining /
                currentUsage.successfulLimit) *
                100,
            ),
          ),
        )
      : 0;

  return (
    <div className="space-y-6" aria-labelledby="yearly-reading-title">
      {canGenerate && (
        <section className="horoscope-panel space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-accent">
                <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Đặc quyền Hội viên Tâm An</span>
              </div>
              <h2
                id="yearly-reading-title"
                className="font-display text-xl font-semibold text-ink"
              >
                Tạo bản chiêm nghiệm mới
              </h2>
              <p className="text-sm text-muted leading-relaxed max-w-2xl">
                Nhập ngày sinh và năm muốn soi chiếu. AI sẽ gợi mở 4 khía cạnh
                thực tế để bạn tự suy ngẫm và lập kế hoạch.
              </p>
            </div>
          </div>

          {/* Quota HUD */}
          <div className="rounded-2xl border border-line bg-surface-soft/50 p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs text-muted">
                  Bản thành công còn lại (24h)
                </span>
                <strong className="font-semibold text-ink tabular-nums">
                  {currentUsage.successfulRemaining}/
                  {currentUsage.successfulLimit} bản
                </strong>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs text-muted">
                  Lượt gọi AI còn lại (24h)
                </span>
                <strong className="font-semibold text-ink tabular-nums">
                  {currentUsage.attemptsRemaining}/
                  {currentUsage.providerAttemptLimit} lượt
                </strong>
              </div>
            </div>

            <div className="horoscope-quota-bar" aria-hidden="true">
              <div
                className={`horoscope-quota-fill ${
                  quotaExhausted ? "horoscope-quota-fill--empty" : ""
                }`}
                style={{ width: `${remainingPercent}%` }}
              />
            </div>

            {currentUsage.inProgress > 0 && (
              <p className="text-xs text-muted tabular-nums">
                Đang có {currentUsage.inProgress} lượt xử lý tạm giữ suất trong
                24 giờ.
              </p>
            )}

            {quotaExhausted && (
              <p
                role="status"
                className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200 leading-relaxed"
              >
                Bạn đã dùng hết hạn mức tạo bản mới trong 24 giờ qua.
                {nextUsableLabel
                  ? ` Dự kiến tạo tiếp từ ${nextUsableLabel}.`
                  : " Bạn vẫn có thể đọc lại các bản đã lưu bên dưới."}
              </p>
            )}
          </div>

          {/* Generation Form */}
          <form
            onSubmit={(event) => void generate(event)}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="yearly-birth-date"
                  className="flex items-center gap-1.5 text-sm font-medium text-ink"
                >
                  <Calendar
                    className="w-4 h-4 text-accent"
                    aria-hidden="true"
                  />
                  <span>Ngày sinh</span>
                </label>
                <input
                  id="yearly-birth-date"
                  type="date"
                  min="1900-01-01"
                  max={todayIso}
                  required
                  disabled={busy || quotaExhausted}
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="horoscope-input"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="yearly-target-year"
                  className="flex items-center gap-1.5 text-sm font-medium text-ink"
                >
                  <Sparkles
                    className="w-4 h-4 text-accent"
                    aria-hidden="true"
                  />
                  <span>Năm muốn chiêm nghiệm</span>
                </label>
                <input
                  id="yearly-target-year"
                  type="number"
                  min={2000}
                  max={2100}
                  required
                  disabled={busy || quotaExhausted}
                  value={year}
                  onChange={(e) => setYear(Number(e.target.value))}
                  className="horoscope-input tabular-nums"
                />
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {quickYears.map((targetYear, idx) => {
                    const isActive = year === targetYear;
                    return (
                      <button
                        key={targetYear}
                        type="button"
                        disabled={busy || quotaExhausted}
                        aria-pressed={isActive}
                        onClick={() => setYear(targetYear)}
                        className={`horoscope-year-chip ${
                          isActive ? "horoscope-year-chip--active" : ""
                        }`}
                      >
                        {idx === 0 ? "Năm nay" : "Năm sau"} ({targetYear})
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <label className="horoscope-consent-box text-xs sm:text-sm text-ink leading-relaxed">
              <input
                type="checkbox"
                required
                disabled={busy || quotaExhausted}
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-1 h-4 w-4 shrink-0 accent-[var(--ui-accent)]"
              />
              <span>
                Tôi đồng ý gửi ngày sinh và năm lựa chọn tới dịch vụ AI (Google
                Gemini hoặc nhà cung cấp dự phòng) để tạo diễn giải, và lưu kết
                quả vào tài khoản.
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={
                  busy ||
                  loadingHistory ||
                  !consent ||
                  !canGenerate ||
                  quotaExhausted
                }
                className="tltl-btn-primary min-h-12 px-6 disabled:opacity-55 disabled:cursor-not-allowed"
              >
                <Sparkles
                  className={`w-4 h-4 ${busy ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                <span>
                  {busy
                    ? "Đang tạo diễn giải…"
                    : quotaExhausted
                      ? "Đã hết suất 24 giờ"
                      : "Tạo diễn giải"}
                </span>
              </button>
            </div>
          </form>

          {submitMessage && (
            <p
              role="alert"
              className="rounded-xl border border-accent/35 bg-accent/5 px-4 py-3 text-sm text-ink"
            >
              {submitMessage}
            </p>
          )}

          <details className="rounded-2xl border border-line bg-surface-soft/35 p-3.5 text-xs text-muted">
            <summary className="flex cursor-pointer items-center gap-2 font-semibold text-ink">
              <ShieldCheck
                className="w-4 h-4 text-accent shrink-0"
                aria-hidden="true"
              />
              <span>Quy tắc tính lượt & dữ liệu gửi AI</span>
            </summary>
            <div className="mt-3 space-y-2 leading-relaxed">
              <p>
                Trong 24 giờ gần nhất, mỗi tài khoản được nhận tối đa 3 bản diễn
                giải thành công và thực hiện tối đa 5 lượt gọi AI. Lượt thất bại
                vẫn tính vào giới hạn 5 lượt; lượt chờ quá 10 phút sẽ được đóng
                khi bạn tạo yêu cầu tiếp theo.
              </p>
              <p>
                Khi bạn xác nhận đồng ý, máy chủ chỉ gửi ngày sinh đã nhập và
                năm đã chọn tới Google Gemini (hoặc nhà cung cấp dự phòng khi
                dịch vụ chính gián đoạn). Check-in cảm xúc, nhật ký và ghi chú
                cá nhân không được đính kèm.
              </p>
              <p>
                Bạn có thể xóa lịch sử diễn giải này cùng dữ liệu cá nhân bất kỳ
                lúc nào tại <strong>Cài đặt → Xóa dữ liệu cá nhân</strong>.
              </p>
            </div>
          </details>
        </section>
      )}

      {/* AI Waiting Skeleton */}
      {busy && (
        <section
          role="status"
          aria-live="polite"
          className="horoscope-panel space-y-4"
        >
          <div className="flex items-center gap-2 text-sm font-medium text-accent">
            <Sparkles className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>
              AI đang tổng hợp 4 khía cạnh chiêm nghiệm cho năm {year}…
            </span>
          </div>
          <p className="text-xs text-muted">
            Quá trình này thường mất khoảng 5–15 giây. Bạn vui lòng giữ nguyên
            trang để nhận trọn vẹn kết quả.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[0, 1, 2, 3].map((idx) => (
              <div key={idx} className="horoscope-skeleton h-32" />
            ))}
          </div>
        </section>
      )}

      {/* Saved Readings History (Auto-loaded) */}
      <section className="horoscope-panel space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <History className="w-4 h-4 text-accent" aria-hidden="true" />
            <h2
              id={canGenerate ? undefined : "yearly-reading-title"}
              className="font-display text-xl font-semibold text-ink"
            >
              Bản chiêm nghiệm đã lưu
            </h2>
            {historyLoaded && (
              <span className="rounded-full border border-line bg-surface-soft/70 px-2.5 py-0.5 text-xs font-medium text-muted tabular-nums">
                {readings.length} bản
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={busy || loadingHistory}
            onClick={() => void load()}
            className="tltl-btn-secondary min-h-10 px-3.5 text-xs disabled:opacity-55"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loadingHistory ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>{loadingHistory ? "Đang tải…" : "Làm mới"}</span>
          </button>
        </div>

        {loadingHistory && !historyLoaded ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4" role="status">
            <span className="sr-only">Đang tải các bản chiêm nghiệm đã lưu…</span>
            <div className="horoscope-skeleton h-32" />
            <div className="horoscope-skeleton h-32" />
          </div>
        ) : historyError ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/35 bg-accent/5 p-4 text-sm text-ink"
          >
            <p>{historyError}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="tltl-btn-secondary min-h-10 px-3.5 text-xs"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Thử lại</span>
            </button>
          </div>
        ) : !activeReading ? (
          <div className="rounded-2xl border border-dashed border-line bg-surface-soft/35 p-6 text-center space-y-2">
            <p className="text-sm font-medium text-ink">
              Bạn chưa có bản chiêm nghiệm nào đã lưu.
            </p>
            <p className="text-xs text-muted leading-relaxed">
              {canGenerate
                ? "Hãy nhập ngày sinh và chọn năm ở biểu mẫu phía trên để tạo bản chiêm nghiệm đầu tiên."
                : "Các bản từng tạo trước đây sẽ luôn được lưu lại tại đây để bạn đọc lại bất kỳ lúc nào."}
            </p>
            {!canGenerate && onGoToMembership && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={onGoToMembership}
                  className="tltl-btn-secondary min-h-10 px-4 text-xs"
                >
                  <Crown className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Xem gói Hội viên Tâm An</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-5">
            {readings.length > 1 && (
              <div
                role="tablist"
                aria-label="Chọn bản chiêm nghiệm theo năm"
                className="flex flex-wrap gap-2"
              >
                {readings.map((item, idx) => {
                  const isActive = item.id === activeReading.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      disabled={busy}
                      onClick={() => setSelectedReadingId(item.id)}
                      className={`horoscope-reading-tab ${
                        isActive ? "horoscope-reading-tab--active" : ""
                      }`}
                    >
                      <span className="tabular-nums">Năm {item.year}</span>
                      {idx === 0 && (
                        <span className="rounded-full bg-accent/15 px-1.5 py-0.5 text-[10px] font-semibold text-accent">
                          Mới nhất
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <article className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3.5">
                <div>
                  <h3 className="font-display text-2xl font-semibold text-ink tabular-nums">
                    Năm {activeReading.year}
                  </h3>
                  <p className="text-xs text-muted mt-0.5">
                    4 khía cạnh gợi mở để tự soi chiếu và lập kế hoạch
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleCopyReading()}
                  className="tltl-btn-secondary min-h-10 px-3.5 text-xs"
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
                      ? "Đã chép bản chiêm nghiệm"
                      : copyStatus === "error"
                        ? "Không chép được"
                        : "Chép bản chiêm nghiệm"}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeReading.sections.map((section, index) => (
                  <div
                    key={`${activeReading.id}-${index}`}
                    className="horoscope-section-card"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="horoscope-section-index">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <h4 className="font-display font-semibold text-base text-ink leading-snug">
                        {section.title}
                      </h4>
                    </div>
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink/90">
                      {section.body}
                    </p>
                  </div>
                ))}
              </div>

              <div className="flex items-start gap-2.5 rounded-xl border border-line bg-surface-soft/45 px-3.5 py-2.5 text-xs text-muted leading-relaxed">
                <Info
                  className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{activeReading.disclaimer}</span>
              </div>
            </article>
          </div>
        )}
      </section>
    </div>
  );
}

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  Info,
  LogIn,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Badge } from "@/src/components/ui/badge";
import {
  CALENDAR_NOTES_CHANGED_EVENT,
  CalendarEventItem,
  getAuspiciousHoursForDay,
  getCalendarNotesStorageKey,
  getCanChiDay,
  getCanChiMonth,
  getReliableLunarDate,
  getTraditionalDayDeity,
  loadCalendarPersonalNotes,
  saveCalendarPersonalNotes,
} from "@/src/data/calendarData";
import {
  PLAN_PRESETS,
  buildQuickDateOptions,
  formatDateInputValue,
  getDayCountdownLabel,
  getMatchingCulturalEventsForDate,
  parseDateInputValue,
  sortPlannedNotes,
} from "@/src/data/goodDayHelpers";
import {
  loadCalendarEvents,
  type RemoteContentItem,
} from "@/src/data/contentService";
import { deleteCalendarNote, loadCalendarNotes } from "@/src/data/memoryService";
import { getSessionGeneration, isSessionCurrent } from "@/src/lib/api";
import "@/src/styles/GoodDayScreen.css";

interface DayPlan {
  title: string;
  day: number;
  month: number;
  year: number;
  note?: string;
}

interface GoodDayScreenProps {
  onBackToCulture: () => void;
  onGoToHome?: () => void;
  onGoToCalendar: () => void;
  onGoToRituals: () => void;
  onSaveDayToCalendar: (
    plan: DayPlan,
  ) => Promise<boolean | "remote" | "conflict">;
  currentUserEmail?: string;
  onGoToLogin?: () => void;
}

export const GoodDayScreen: React.FC<GoodDayScreenProps> = ({
  onBackToCulture,
  onGoToHome,
  onGoToCalendar,
  onGoToRituals,
  onSaveDayToCalendar,
  currentUserEmail,
  onGoToLogin,
}) => {
  const today = useMemo(() => new Date(), []);
  const [dateValue, setDateValue] = useState<string>(() =>
    formatDateInputValue(new Date()),
  );
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [saveStatus, setSaveStatus] = useState<
    "idle" | "success" | "remote" | "conflict" | "error"
  >("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const lock = useRef(false);
  const deleteLock = useRef(false);
  const topSectionRef = useRef<HTMLDivElement | null>(null);

  const [personalNotes, setPersonalNotes] = useState<CalendarEventItem[]>(() =>
    loadCalendarPersonalNotes(currentUserEmail),
  );
  const [remoteEvents, setRemoteEvents] = useState<RemoteContentItem[]>([]);

  useEffect(() => {
    let cancelled = false;
    void loadCalendarEvents()
      .then((rows) => {
        if (!cancelled) setRemoteEvents(rows);
      })
      .catch(() => {
        if (!cancelled) setRemoteEvents([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const reload = () =>
      setPersonalNotes(loadCalendarPersonalNotes(currentUserEmail));
    const onStorage = (event: StorageEvent) => {
      if (
        event.key === null ||
        event.key === getCalendarNotesStorageKey(currentUserEmail)
      ) {
        reload();
      }
    };
    reload();
    window.addEventListener(CALENDAR_NOTES_CHANGED_EVENT, reload);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CALENDAR_NOTES_CHANGED_EVENT, reload);
      window.removeEventListener("storage", onStorage);
    };
  }, [currentUserEmail]);

  const quickDateOptions = useMemo(() => buildQuickDateOptions(today), [today]);

  const parsedDate = useMemo(() => parseDateInputValue(dateValue), [dateValue]);

  const calendarFacts = useMemo(() => {
    if (!parsedDate) return null;
    const { year, month, day, date } = parsedDate;
    const lunar = getReliableLunarDate(day, month, year);
    const canChiDay = getCanChiDay(date);
    const weekdayLabel = date.toLocaleDateString("vi-VN", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    return {
      day,
      month,
      year,
      weekdayLabel,
      countdown: getDayCountdownLabel(day, month, year, today),
      lunar,
      canChiDay,
      canChiMonth: getCanChiMonth(lunar.lunarMonth, lunar.lunarYear),
      dayDeity: getTraditionalDayDeity(date, canChiDay.chi),
      hours: getAuspiciousHoursForDay(canChiDay.chi),
      matchingEvents: getMatchingCulturalEventsForDate(
        day,
        month,
        year,
        remoteEvents,
      ),
    };
  }, [parsedDate, remoteEvents, today]);

  const groupedNotes = useMemo(
    () => sortPlannedNotes(personalNotes, today),
    [personalNotes, today],
  );

  const resetStatus = () => {
    setSaveStatus("idle");
    setErrorMessage("");
  };

  const handleApplyPreset = (presetTitle: string, presetNote: string) => {
    setTitle(presetTitle);
    if (!note.trim()) {
      setNote(presetNote);
    }
    resetStatus();
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (lock.current) return;
    resetStatus();

    const parsed = parseDateInputValue(dateValue);
    const cleanTitle = title.trim();
    const cleanNote = note.trim();

    if (!parsed || !cleanTitle) {
      setErrorMessage("Bạn hãy chọn ngày hợp lệ và nhập việc muốn chuẩn bị.");
      setSaveStatus("error");
      return;
    }

    lock.current = true;
    setSaving(true);
    let result: boolean | "remote" | "conflict" = false;
    try {
      result = await onSaveDayToCalendar({
        title: cleanTitle,
        day: parsed.day,
        month: parsed.month,
        year: parsed.year,
        ...(cleanNote ? { note: cleanNote } : {}),
      });
    } catch {
      result = false;
    } finally {
      lock.current = false;
      setSaving(false);
    }

    if (result === "conflict") {
      setErrorMessage(
        "Ngày này đã có kế hoạch cùng tên với nội dung khác. Hãy đổi tiêu đề để lưu thành mục riêng.",
      );
      setSaveStatus("conflict");
      return;
    }

    if (!result) {
      setErrorMessage(
        "Chưa xác nhận được kế hoạch. Hãy kiểm tra kết nối hoặc mở Lịch văn hóa trước khi thử lại.",
      );
      setSaveStatus("error");
      return;
    }

    setSaveStatus(result === "remote" ? "remote" : "success");
    setPersonalNotes(loadCalendarPersonalNotes(currentUserEmail));
    setTitle("");
    setNote("");
  };

  const handleDeleteNote = async (item: CalendarEventItem) => {
    if (deleteLock.current) return;
    const gen = getSessionGeneration();
    const email = currentUserEmail;
    deleteLock.current = true;
    setDeletingId(item.id);
    setDeleteError("");
    let deletedRemote = false;

    try {
      const rows = email ? await loadCalendarNotes() : [];
      if (!Array.isArray(rows)) throw new Error("Invalid calendar notes list");
      const isRemote = rows.some((row) => row.id === item.id);
      if (!isSessionCurrent(gen)) return;

      if (isRemote) {
        await deleteCalendarNote(item.id);
        deletedRemote = true;
      }
      if (!isSessionCurrent(gen)) return;

      const next = loadCalendarPersonalNotes(email).filter(
        (entry) => entry.id !== item.id,
      );
      if (!saveCalendarPersonalNotes(email, next)) {
        if (deletedRemote) {
          setPersonalNotes(next);
          setConfirmDeleteId(null);
          setDeleteError(
            "Đã xóa trên tài khoản. Bản lưu trên thiết bị chưa cập nhật.",
          );
          return;
        }
        setDeleteError(
          "Chưa cập nhật được lịch trên thiết bị. Hãy kiểm tra lại trước khi thử tiếp.",
        );
        return;
      }

      setPersonalNotes(next);
      setConfirmDeleteId(null);
    } catch {
      if (!isSessionCurrent(gen)) return;
      setDeleteError(
        "Chưa xóa được kế hoạch. Hãy kiểm tra kết nối rồi thử lại.",
      );
    } finally {
      deleteLock.current = false;
      setDeletingId(null);
    }
  };

  const handleInspectPlanDate = (item: CalendarEventItem) => {
    const target = new Date(item.year, item.month - 1, item.day);
    setDateValue(formatDateInputValue(target));
    resetStatus();
    topSectionRef.current?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  const renderPlanCard = (item: CalendarEventItem) => {
    const countdown = getDayCountdownLabel(
      item.day,
      item.month,
      item.year,
      today,
    );
    const isConfirming = confirmDeleteId === item.id;
    const isDeleting = deletingId === item.id;
    const lunarInfo = getReliableLunarDate(item.day, item.month, item.year);
    const lunarLabel =
      item.lunarDate ||
      `Âm lịch: ${lunarInfo.lunarDay}/${lunarInfo.lunarMonth} (${lunarInfo.canChiYear})`;
    const hasCustomNote =
      Boolean(item.shortDesc) &&
      item.shortDesc !== "Ngày dự định do bạn chọn.";

    return (
      <div key={item.id} className="goodday-plan-item">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className={
                  countdown.isPast
                    ? "text-xs px-2.5 py-0.5 border-line bg-surface-soft text-muted rounded-full"
                    : countdown.diffDays === 0
                      ? "text-xs px-2.5 py-0.5 border-accent/30 bg-accent-soft text-accent font-semibold rounded-full"
                      : "text-xs px-2.5 py-0.5 border-gold/30 bg-gold-soft text-gold font-semibold rounded-full"
                }
              >
                {countdown.label}
              </Badge>
              <span className="text-xs font-semibold text-muted tabular-nums">
                {item.day}/{item.month}/{item.year}
              </span>
              <span className="text-xs text-muted">· {lunarLabel}</span>
            </div>
            <h4 className="font-display font-bold text-base text-ink leading-snug">
              {item.title}
            </h4>
            {hasCustomNote && (
              <p className="text-sm text-ink/80 leading-relaxed">
                {item.shortDesc}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleInspectPlanDate(item)}
              className="rounded-lg border border-line bg-surface-soft px-2.5 py-1.5 text-xs font-semibold text-ink hover:border-accent/45 hover:text-accent transition-colors cursor-pointer !min-h-0"
            >
              Xem lịch ngày này
            </button>
            {!isConfirming && (
              <button
                type="button"
                disabled={Boolean(deletingId)}
                onClick={() => {
                  setDeleteError("");
                  setConfirmDeleteId(item.id);
                }}
                aria-label={`Xóa kế hoạch ${item.title}`}
                title="Xóa kế hoạch"
                className="rounded-lg p-1.5 text-muted hover:text-danger hover:bg-danger-soft/70 transition-colors cursor-pointer !min-h-0"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {isConfirming && (
          <div
            role="alertdialog"
            aria-label="Xác nhận xóa kế hoạch"
            className="rounded-xl border border-danger/30 bg-danger-soft p-3 text-xs space-y-2"
          >
            <p className="font-medium text-danger leading-relaxed">
              {currentUserEmail && item.synced
                ? "Xóa kế hoạch này khỏi tài khoản và thiết bị?"
                : "Xóa kế hoạch này khỏi thiết bị?"}
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setConfirmDeleteId(null)}
                className="rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-semibold text-ink hover:bg-surface-soft cursor-pointer !min-h-0"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => void handleDeleteNote(item)}
                className="rounded-lg bg-danger-action hover:bg-danger-action-hover px-2.5 py-1 text-xs font-semibold text-on-action cursor-pointer !min-h-0"
              >
                {isDeleting ? "Đang xóa…" : "Xác nhận xóa"}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="screen-shell" ref={topSectionRef}>
      <main className="page-container max-w-6xl">
        {/* Top Breadcrumb & Quick Links */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3 text-xs text-muted">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToCulture}
              className="hover:text-accent cursor-pointer transition-colors"
            >
              Khám phá
            </button>
            <span>/</span>
            <span className="text-accent font-semibold">
              Kế hoạch ngày dự định
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onGoToCalendar}
              className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink hover:border-accent/50 hover:text-accent transition-colors cursor-pointer !min-h-0 h-8"
            >
              <Calendar className="w-3.5 h-3.5 text-accent" />
              <span>Lịch văn hóa</span>
            </button>
            <button
              type="button"
              onClick={onGoToRituals}
              className="inline-flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent-soft px-3 py-1 text-xs font-semibold text-accent hover:border-accent transition-colors cursor-pointer !min-h-0 h-8"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Cẩm nang nghi lễ</span>
            </button>
          </div>
        </div>

        {/* Compact Masthead */}
        <header className="mb-6">
          <div className="text-xs uppercase font-bold tracking-wider text-accent mb-1 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-action" />
            <span>LỊCH ÂM DƯƠNG · KẾ HOẠCH CÁ NHÂN</span>
          </div>
          <h1 className="page-title mb-1.5">Kế hoạch ngày dự định</h1>
          <p className="text-sm sm:text-base text-ink/85 max-w-3xl leading-relaxed">
            Đối chiếu nhanh lịch Âm Dương, tiết khí và giờ truyền thống cho ngày
            bạn chọn, rồi lưu việc cần chuẩn bị thẳng vào lịch cá nhân.
          </p>
        </header>

        {/* Main 2-Column Workspace (Above the fold) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start mb-10">
          {/* Left Column (7 cols): Plan Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 rounded-3xl border border-line bg-surface p-5 sm:p-6 shadow-xs space-y-5"
          >
            <div className="flex items-center gap-3 pb-3.5 border-b border-line">
              <div className="w-9 h-9 rounded-xl bg-accent-soft text-accent border border-accent/20 flex items-center justify-center shrink-0">
                <CalendarDays className="w-4 h-4" />
              </div>
              <div>
                <h2 className="font-display text-lg sm:text-xl font-bold text-ink">
                  Lập kế hoạch & ghi nhớ chuẩn bị
                </h2>
                <p className="text-xs text-muted">
                  Tự động đồng bộ sang Lịch văn hóa trên mọi màn hình
                </p>
              </div>
            </div>

            {/* Quick Date Picker Chips */}
            <div className="space-y-2">
              <span className="block text-xs font-bold uppercase tracking-wider text-muted">
                Chọn nhanh mốc ngày
              </span>
              <div className="flex flex-wrap gap-2">
                {quickDateOptions.map((opt) => {
                  const isActive = dateValue === opt.value;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={saving}
                      aria-pressed={isActive}
                      onClick={() => {
                        setDateValue(opt.value);
                        resetStatus();
                      }}
                      className={`goodday-quick-btn ${isActive ? "goodday-quick-btn--active" : ""}`}
                    >
                      <span>{opt.label}</span>
                      <span className="opacity-80 tabular-nums">
                        {opt.displayDate}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Date Input */}
            <div>
              <label
                htmlFor="planned-date"
                className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5"
              >
                1. Ngày dự định (Dương lịch)
              </label>
              <input
                id="planned-date"
                type="date"
                required
                value={dateValue}
                disabled={saving}
                onChange={(event) => {
                  setDateValue(event.target.value);
                  resetStatus();
                }}
                className="w-full min-h-11 rounded-xl border border-line bg-surface-soft/50 px-4 py-2.5 text-sm font-medium text-ink focus:outline-none focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/15 transition-colors"
              />
            </div>

            {/* Preset Suggestions */}
            <div className="space-y-2">
              <span className="block text-xs font-bold uppercase tracking-wider text-muted">
                Gợi ý loại việc phổ biến
              </span>
              <div className="flex flex-wrap gap-2">
                {PLAN_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      handleApplyPreset(preset.defaultTitle, preset.defaultNote)
                    }
                    className="goodday-preset-chip"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Title Input */}
            <div>
              <label
                htmlFor="planned-title"
                className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5"
              >
                2. Việc bạn muốn chuẩn bị
                <span className="ml-1 text-danger">*</span>
              </label>
              <input
                id="planned-title"
                type="text"
                required
                maxLength={120}
                value={title}
                disabled={saving}
                onChange={(event) => {
                  setTitle(event.target.value);
                  resetStatus();
                }}
                placeholder="Ví dụ: Lễ cúng gia tiên, Họp mặt gia đình, Mở việc đầu tháng…"
                className="w-full min-h-11 rounded-xl border border-line bg-surface-soft/50 px-4 py-2.5 text-sm text-ink placeholder:text-subtle focus:outline-none focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/15 transition-colors"
              />
            </div>

            {/* Optional Note Textarea (mapped to BE note field) */}
            <div>
              <label
                htmlFor="planned-note"
                className="block text-xs font-bold uppercase tracking-wider text-muted mb-1.5"
              >
                3. Ghi chú / Việc cần chuẩn bị
                <span className="ml-1 font-normal normal-case text-subtle">
                  (không bắt buộc)
                </span>
              </label>
              <textarea
                id="planned-note"
                rows={3}
                maxLength={2000}
                value={note}
                disabled={saving}
                onChange={(event) => {
                  setNote(event.target.value);
                  resetStatus();
                }}
                placeholder="Ví dụ: Mua hoa cúc vàng, trái cây theo mùa, nhắc người thân về sớm…"
                className="w-full rounded-xl border border-line bg-surface-soft/50 px-4 py-2.5 text-sm text-ink placeholder:text-subtle focus:outline-none focus:border-accent focus:bg-surface focus:ring-2 focus:ring-accent/15 transition-colors resize-none"
              />
            </div>

            {/* Save Status Live Region */}
            <div aria-live="polite" aria-atomic="true">
              {(saveStatus === "error" || saveStatus === "conflict") && (
                <div
                  role="alert"
                  className="goodday-status-banner goodday-status-banner--error"
                >
                  <Info className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {saveStatus === "remote" && (
                <div
                  role="status"
                  className="goodday-status-banner goodday-status-banner--remote"
                >
                  <Info className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Đã lưu vào tài khoản. Lịch trên thiết bị chưa cập nhật, bạn
                    không cần gửi lại.
                  </span>
                </div>
              )}

              {saveStatus === "success" && (
                <div
                  role="status"
                  className="goodday-status-banner goodday-status-banner--success"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Đã lưu kế hoạch vào Lịch văn hóa cá nhân thành công.
                  </span>
                </div>
              )}
            </div>

            {/* Submit & Sync Status Row */}
            <div className="space-y-3 pt-1">
              <Button
                type="submit"
                disabled={saving}
                className="w-full sm:w-auto min-h-11 px-6 rounded-xl bg-action hover:bg-action-hover text-on-action font-semibold cursor-pointer shadow-sm gap-2"
              >
                <CalendarDays className="w-4 h-4" />
                <span>
                  {saving ? "Đang lưu…" : "Lưu ngày dự định vào lịch"}
                </span>
              </Button>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-accent/20 bg-accent-soft/50 px-3.5 py-2.5 text-xs text-muted">
                <div className="flex items-start gap-2">
                  <Info className="w-4 h-4 text-accent shrink-0 mt-0.5" />
                  <span>
                    {currentUserEmail
                      ? `Đang đồng bộ với tài khoản ${currentUserEmail}.`
                      : "Chế độ khách: kế hoạch chỉ lưu trên thiết bị này."}
                  </span>
                </div>
                {!currentUserEmail && onGoToLogin && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={onGoToLogin}
                    className="inline-flex items-center gap-1 font-semibold text-accent hover:underline cursor-pointer !min-h-0"
                  >
                    <LogIn className="w-3.5 h-3.5" />
                    <span>Đăng nhập để đồng bộ</span>
                  </button>
                )}
              </div>
            </div>
          </form>

          {/* Right Column (5 cols, sticky): Realtime Traditional Calendar Reference */}
          <aside className="lg:col-span-5 lg:sticky lg:top-24">
            <section
              aria-labelledby="selected-date-calendar-facts"
              className="goodday-facts-card p-5 sm:p-6 space-y-4"
            >
              {calendarFacts ? (
                <>
                  <div className="flex items-start justify-between gap-3 pb-3 border-b border-gold/25">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-gold flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>ĐỐI CHIẾU LỊCH TRUYỀN THỐNG</span>
                      </span>
                      <h2
                        id="selected-date-calendar-facts"
                        className="mt-1 font-display text-lg sm:text-xl font-bold text-ink leading-snug capitalize"
                      >
                        {calendarFacts.weekdayLabel}
                      </h2>
                    </div>
                    <Badge
                      variant="outline"
                      className={
                        calendarFacts.countdown.isPast
                          ? "shrink-0 text-xs px-2.5 py-0.5 border-line bg-surface text-muted rounded-full"
                          : "shrink-0 text-xs px-2.5 py-0.5 border-accent/25 bg-accent-soft text-accent font-semibold rounded-full"
                      }
                    >
                      {calendarFacts.countdown.label}
                    </Badge>
                  </div>

                  {/* Matching Cultural Events or Lunar Milestones */}
                  {calendarFacts.matchingEvents.length > 0 && (
                    <div className="space-y-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-accent block">
                        Dấu mốc văn hóa trùng ngày
                      </span>
                      <div className="space-y-1.5">
                        {calendarFacts.matchingEvents.map((evt) => (
                          <div
                            key={evt.id}
                            className="rounded-xl border border-accent/25 bg-accent-soft/60 px-3 py-2 text-xs"
                          >
                            <strong className="font-semibold text-ink block">
                              {evt.title}
                            </strong>
                            <span className="text-accent font-medium">
                              {evt.typeLabel}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Lunar & Can Chi Grid */}
                  <dl className="grid grid-cols-2 gap-2.5">
                    <div className="rounded-xl border border-line bg-surface p-3">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                        Ngày âm lịch
                      </dt>
                      <dd className="mt-1 text-sm font-bold text-ink tabular-nums">
                        {calendarFacts.lunar.lunarDay}/
                        {calendarFacts.lunar.lunarMonth}/
                        {calendarFacts.lunar.lunarYear}
                        {calendarFacts.lunar.isLeapMonth ? " (nhuận)" : ""}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-line bg-surface p-3">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                        Tiết khí
                      </dt>
                      <dd className="mt-1 text-sm font-bold text-ink">
                        {calendarFacts.lunar.solarTerm || "Đang cập nhật"}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-line bg-surface p-3">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                        Can Chi ngày
                      </dt>
                      <dd className="mt-1 text-sm font-bold text-ink">
                        {calendarFacts.canChiDay.name}
                      </dd>
                    </div>
                    <div className="rounded-xl border border-line bg-surface p-3">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                        Can Chi tháng âm
                      </dt>
                      <dd className="mt-1 text-sm font-bold text-ink">
                        {calendarFacts.canChiMonth}
                      </dd>
                    </div>
                    <div className="col-span-2 rounded-xl border border-line bg-surface p-3 flex items-center justify-between gap-2">
                      <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                        Sao trực ngày (tham khảo)
                      </dt>
                      <dd className="text-sm font-bold text-gold">
                        {calendarFacts.dayDeity || "Chưa có dữ liệu"}
                      </dd>
                    </div>
                  </dl>

                  {/* 6 Auspicious Hours Pills */}
                  <div className="rounded-2xl border border-line bg-surface p-3.5 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-accent">
                      <Clock className="w-3.5 h-3.5" />
                      <span>6 khung giờ hoàng đạo truyền thống</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {calendarFacts.hours.map((slot) => (
                        <span key={slot} className="goodday-hour-pill">
                          {slot}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Single concise transparency line */}
                  <p className="text-xs leading-relaxed text-muted flex items-start gap-2 pt-1">
                    <Info className="w-3.5 h-3.5 text-gold shrink-0 mt-0.5" />
                    <span>
                      Thông tin mang tính tham khảo phong tục văn hóa, không xếp
                      hạng ngày tốt/xấu hay dự báo kết quả.
                    </span>
                  </p>
                </>
              ) : (
                <div className="py-6 text-center space-y-2">
                  <h2
                    id="selected-date-calendar-facts"
                    className="font-display text-base font-bold text-ink"
                  >
                    Chọn một ngày để xem đối chiếu
                  </h2>
                  <p className="text-xs text-muted">
                    Nhập hoặc chọn nhanh ngày dự định bên trái để xem lịch âm,
                    tiết khí và giờ truyền thống.
                  </p>
                </div>
              )}
            </section>
          </aside>
        </div>

        {/* Saved Planned Dates Section */}
        <section
          aria-labelledby="saved-plans-heading"
          className="rounded-3xl border border-line bg-surface p-5 sm:p-6 shadow-xs space-y-5"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-line">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-accent">
                DANH SÁCH CÁ NHÂN
              </span>
              <h2
                id="saved-plans-heading"
                className="font-display text-lg sm:text-xl font-bold text-ink"
              >
                Kế hoạch dự định của bạn ({personalNotes.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={onGoToCalendar}
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline cursor-pointer !min-h-0 self-start sm:self-auto"
            >
              <span>Xem trên lưới lịch tháng</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {deleteError && (
            <p
              role="alert"
              className="rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger"
            >
              {deleteError}
            </p>
          )}

          {personalNotes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line bg-surface-soft/35 px-4 py-8 text-center space-y-2">
              <p className="font-semibold text-sm text-ink">
                Bạn chưa lưu ngày dự định nào
              </p>
              <p className="text-xs sm:text-sm text-muted max-w-md mx-auto leading-relaxed">
                Chọn ngày ở biểu mẫu phía trên, ghi lại việc cần chuẩn bị rồi
                bấm lưu để theo dõi đếm ngược và đồng bộ sang Lịch văn hóa.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {groupedNotes.upcoming.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gold">
                    Sắp tới ({groupedNotes.upcoming.length})
                  </h3>
                  <div className="space-y-3">
                    {groupedNotes.upcoming.map(renderPlanCard)}
                  </div>
                </div>
              )}

              {groupedNotes.past.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                    Đã qua ({groupedNotes.past.length})
                  </h3>
                  <div className="space-y-3 opacity-85">
                    {groupedNotes.past.map(renderPlanCard)}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Bottom Nav Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 mt-8 pt-6 border-t border-line">
          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <Button
              type="button"
              variant="outline"
              onClick={onGoToCalendar}
              className="rounded-xl border-line hover:border-accent/50 text-ink font-semibold cursor-pointer gap-2 flex-1 sm:flex-initial min-h-11 px-5"
            >
              <span>Mở Lịch văn hóa</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={onGoToRituals}
              className="rounded-xl border-line hover:border-accent/50 text-ink font-semibold cursor-pointer gap-2 flex-1 sm:flex-initial min-h-11 px-5"
            >
              <BookOpen className="w-4 h-4 text-accent" />
              <span>Cẩm nang nghi lễ</span>
            </Button>
          </div>

          {onGoToHome && (
            <Button
              type="button"
              variant="ghost"
              onClick={onGoToHome}
              className="text-xs font-semibold text-muted hover:text-accent cursor-pointer gap-1.5"
            >
              <span>Về Trang chủ</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      </main>
    </div>
  );
};

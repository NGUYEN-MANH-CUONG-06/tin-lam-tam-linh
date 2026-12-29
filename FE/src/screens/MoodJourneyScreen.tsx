import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Bookmark,
  Calendar,
  CheckCircle2,
  Flower2,
  Heart,
  Lock,
  LogIn,
  NotebookPen,
  ScrollText,
  Search,
  Sparkles,
  Star,
  Trash2,
  X,
} from "lucide-react";

import type { SavedSignalItem } from "./AccountScreen";
import { MoodHistoryPanel } from "../components/MoodHistoryPanel";
import {
  computeJourneySummary,
  filterJourneySignals,
} from "../data/moodJourneyHelpers";
import "../styles/MoodJourneyScreen.css";

interface MoodJourneyScreenProps {
  savedSignals: SavedSignalItem[];
  isLoggedIn: boolean;
  onBack: () => void;
  onGoToMood: () => void;
  onGoToSignalResult: (entryId: string) => void;
  onGoToLogin?: () => void;
  onToggleFavorite?: (id: string) => void | Promise<void>;
  onDeleteSignal?: (id: string) => boolean | Promise<boolean>;
}

function JourneyNote({ text, date }: { text: string; date: string }) {
  const [open, setOpen] = useState(false);
  const id = React.useId();
  const label = open ? "Ẩn tâm sự" : "Xem tâm sự";
  return (
    <div className="journey-entry-journal">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        aria-label={date ? `${label} ngày ${date}` : label}
        className="flex min-h-9 w-full items-center gap-2 rounded-lg text-xs font-semibold text-accent cursor-pointer !min-h-0 py-1.5"
        onClick={() => setOpen((value) => !value)}
      >
        <Heart aria-hidden="true" className="h-3.5 w-3.5" />
        <span>{label}</span>
      </button>
      <p
        id={id}
        hidden={!open}
        className="m-0 pb-1 whitespace-pre-wrap text-sm leading-relaxed text-ink [overflow-wrap:anywhere]"
      >
        {open ? text : null}
      </p>
    </div>
  );
}

const parseSavedDate = (value: string): number => {
  const match = value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return Number.NaN;

  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);

  if (year < 1 || month < 1 || month > 12 || day < 1 || day > 31) {
    return Number.NaN;
  }

  const date = new Date(0);
  date.setHours(0, 0, 0, 0);
  date.setFullYear(year, month - 1, day);

  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return Number.NaN;
  }

  return date.getTime();
};

export const MoodJourneyScreen: React.FC<MoodJourneyScreenProps> = ({
  savedSignals,
  isLoggedIn,
  onBack,
  onGoToMood,
  onGoToSignalResult,
  onGoToLogin,
  onToggleFavorite,
  onDeleteSignal,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedMood, setSelectedMood] = useState("");
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const summary = useMemo(
    () => computeJourneySummary(savedSignals),
    [savedSignals],
  );

  const moodOptions = useMemo(
    () => [...new Set(savedSignals.map((item) => item.mood).filter(Boolean))],
    [savedSignals],
  );

  const hasActiveFilter = Boolean(
    searchQuery.trim() || selectedMood || onlyStarred,
  );

  const entries = useMemo(() => {
    const filtered = filterJourneySignals(savedSignals, {
      mood: selectedMood,
      onlyStarred,
      query: searchQuery,
    });

    return filtered
      .map((item, index) => {
        const timestamp = parseSavedDate(item.date);
        const hasCreatedAt =
          typeof item.createdAt === "number" &&
          Number.isFinite(item.createdAt) &&
          item.createdAt > 0 &&
          Number.isFinite(new Date(item.createdAt).getTime());

        return {
          item,
          index,
          sortTimestamp: hasCreatedAt ? item.createdAt! : timestamp,
        };
      })
      .sort((a, b) => {
        const firstValid = Number.isFinite(a.sortTimestamp);
        const secondValid = Number.isFinite(b.sortTimestamp);
        if (!firstValid && !secondValid) return a.index - b.index;
        if (!firstValid) return 1;
        if (!secondValid) return -1;
        return b.sortTimestamp - a.sortTimestamp || a.index - b.index;
      });
  }, [savedSignals, selectedMood, onlyStarred, searchQuery]);

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedMood("");
    setOnlyStarred(false);
  };

  const handleConfirmDelete = async (id: string) => {
    if (!onDeleteSignal || deletingId) return;
    setDeletingId(id);
    try {
      const removed = await onDeleteSignal(id);
      if (removed) {
        setConfirmDeleteId(null);
      }
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="screen-shell">
      <main className="page-container max-w-5xl py-4 sm:py-7 space-y-6">
        {/* Top Breadcrumb & Quick CTA */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-muted">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBack}
              className="hover:text-accent cursor-pointer transition-colors !min-h-0"
            >
              Góc cá nhân
            </button>
            <span>/</span>
            <span className="text-accent font-semibold">
              Hành trình cảm xúc
            </span>
          </div>

          <button
            type="button"
            onClick={onGoToMood}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-full border border-accent/25 bg-accent-soft px-3.5 py-1 text-xs font-semibold text-accent hover:border-accent transition-colors cursor-pointer !min-h-0 h-8"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Check-in hôm nay</span>
          </button>
        </div>

        {/* Compact Vietnamese Masthead */}
        <header className="space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-accent">
            <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sổ tay tâm an · Lưu giữ chiêm nghiệm</span>
          </div>
          <h1
            tabIndex={-1}
            className="page-title outline-none focus:outline-none border-0"
          >
            Nhìn lại hành trình chiêm nghiệm
          </h1>
          <p className="text-sm sm:text-base text-muted leading-relaxed max-w-3xl">
            Tập hợp những lời gợi mở và dòng suy tư bạn đã trân quý lưu giữ, ghi
            dấu những khoảnh khắc dừng lại để chăm sóc nội tâm.
          </p>
        </header>

        {!isLoggedIn ? (
          /* UNIFIED GUEST EXPERIENCE CARD */
          <section className="journey-guest-card space-y-6">
            <div className="max-w-2xl space-y-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/35 bg-gold-soft px-3 py-1 text-xs font-semibold text-gold">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Không gian riêng tư theo tài khoản</span>
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-ink leading-snug">
                Đăng nhập để mở lại trọn vẹn hành trình của bạn
              </h2>
              <p className="text-sm sm:text-base text-muted leading-relaxed">
                Khi có tài khoản, mọi lượt check-in, tâm sự riêng tư và lời gợi
                mở bạn yêu thích sẽ được mã hóa an toàn và đồng bộ xuyên suốt.
              </p>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-3">
              <div className="rounded-2xl border border-line bg-surface/90 p-4 space-y-1.5">
                <div className="journey-stat-icon-box">
                  <ScrollText className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="font-display text-sm font-bold text-ink">
                  Tổng kết tuần &amp; tháng
                </h3>
                <p className="text-xs text-muted leading-relaxed">
                  Nhìn nhanh nhịp cảm xúc theo giờ Việt Nam qua biểu đồ tỷ lệ
                  trực quan.
                </p>
              </div>

              <div className="rounded-2xl border border-line bg-surface/90 p-4 space-y-1.5">
                <div className="journey-stat-icon-box">
                  <Lock className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="font-display text-sm font-bold text-ink">
                  Nhật ký mã hóa riêng tư
                </h3>
                <p className="text-xs text-muted leading-relaxed">
                  Mỗi dòng tâm sự chỉ thuộc về tài khoản của bạn, không đưa vào
                  đo lường.
                </p>
              </div>

              <div className="rounded-2xl border border-line bg-surface/90 p-4 space-y-1.5">
                <div className="journey-stat-icon-box">
                  <Star className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="font-display text-sm font-bold text-ink">
                  Kho chiêm nghiệm yêu thích
                </h3>
                <p className="text-xs text-muted leading-relaxed">
                  Tìm lại nhanh lời gợi mở cũ theo tâm trạng, từ khóa hoặc dấu
                  sao.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onGoToLogin ?? onBack}
                className="journey-primary-btn"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Đăng nhập để xem hành trình</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onGoToMood}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-5 py-2.5 text-sm font-semibold text-ink hover:border-accent/45 hover:text-accent transition-colors cursor-pointer"
              >
                <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />
                <span>Check-in tâm trạng hôm nay</span>
              </button>
            </div>
          </section>
        ) : (
          <>
            {/* 4 SUMMARY STAT CARDS */}
            <section
              aria-label="Tóm tắt sổ tay chiêm nghiệm"
              className="grid grid-cols-2 lg:grid-cols-4 gap-3.5"
            >
              <div className="journey-stat-card">
                <div className="journey-stat-icon-box">
                  <ScrollText className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="journey-stat-number">{summary.total}</div>
                <div className="journey-stat-label">Lời chiêm nghiệm đã lưu</div>
              </div>

              <div className="journey-stat-card">
                <div className="journey-stat-icon-box">
                  <NotebookPen className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="journey-stat-number">{summary.withJournal}</div>
                <div className="journey-stat-label">Tâm sự đã ghi chép</div>
              </div>

              <div className="journey-stat-card">
                <div className="journey-stat-icon-box">
                  <Star className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="journey-stat-number">{summary.starredCount}</div>
                <div className="journey-stat-label">Mục đánh dấu yêu thích</div>
              </div>

              <div className="journey-stat-card">
                <div className="journey-stat-icon-box">
                  <Flower2 className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="journey-stat-number truncate text-xl sm:text-2xl">
                  {summary.topMood ?? "—"}
                </div>
                <div className="journey-stat-label">Tâm trạng nổi bật</div>
              </div>
            </section>

            {/* MOOD HISTORY & BREAKDOWN */}
            <MoodHistoryPanel isLoggedIn={isLoggedIn} onGoToLogin={onGoToLogin} />

            {/* SAVED SIGNALS TIMELINE */}
            {savedSignals.length === 0 ? (
              <section className="journey-empty-card">
                <div className="journey-empty-icon-wrap">
                  <Flower2 className="w-7 h-7" aria-hidden="true" />
                </div>
                <h2 className="font-display text-2xl font-bold text-ink mb-2">
                  Trang sổ tay này còn đang chờ bạn
                </h2>
                <p className="text-sm sm:text-base text-muted leading-relaxed max-w-md mx-auto mb-6">
                  Bạn chưa lưu lời chiêm nghiệm nào. Hãy chọn tâm trạng hôm nay,
                  đón nhận lời gợi mở và bấm lưu lại ở màn kết quả.
                </p>
                <button
                  type="button"
                  onClick={onGoToMood}
                  className="journey-primary-btn"
                >
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>Khởi đầu với tâm trạng hôm nay</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </section>
            ) : (
              <section aria-labelledby="saved-timeline-title">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <h2
                    id="saved-timeline-title"
                    className="font-display text-xl sm:text-2xl font-bold text-ink tracking-tight flex items-center gap-2"
                  >
                    <ScrollText className="w-5 h-5 text-accent" />
                    <span>Lời chiêm nghiệm đã lưu ({entries.length})</span>
                  </h2>
                  <span className="text-xs text-muted">
                    Hiển thị theo thứ tự gần đây nhất
                  </span>
                </div>

                {/* Search & Filter Toolbar */}
                <div className="journey-toolbar">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="relative flex-1 min-w-[220px]">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                        aria-hidden="true"
                      />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Tìm theo câu gợi mở, tâm sự, việc nhỏ hoặc ngày…"
                        aria-label="Tìm kiếm lời chiêm nghiệm đã lưu"
                        className="journey-search-input"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery("")}
                          aria-label="Xóa từ khóa tìm kiếm"
                          className="journey-icon-btn absolute right-2 top-1/2 -translate-y-1/2"
                        >
                          <X className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    {hasActiveFilter && (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="journey-chip"
                      >
                        Đặt lại lọc
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      aria-pressed={!selectedMood && !onlyStarred}
                      onClick={() => {
                        setSelectedMood("");
                        setOnlyStarred(false);
                      }}
                      className={`journey-chip ${!selectedMood && !onlyStarred ? "journey-chip--active" : ""}`}
                    >
                      Tất cả ({savedSignals.length})
                    </button>

                    <button
                      type="button"
                      aria-pressed={onlyStarred}
                      onClick={() => setOnlyStarred((prev) => !prev)}
                      className={`journey-chip ${onlyStarred ? "journey-chip--active" : ""}`}
                    >
                      <Star
                        className={`h-3.5 w-3.5 ${onlyStarred ? "fill-current" : ""}`}
                        aria-hidden="true"
                      />
                      <span>Yêu thích ({summary.starredCount})</span>
                    </button>

                    {moodOptions.map((mood) => {
                      const active = selectedMood === mood;
                      return (
                        <button
                          key={mood}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setSelectedMood(active ? "" : mood)}
                          className={`journey-chip ${active ? "journey-chip--active" : ""}`}
                        >
                          {mood}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {entries.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-line bg-surface-soft/40 p-8 text-center space-y-2.5">
                    <p className="font-semibold text-sm text-ink">
                      Không tìm thấy lời chiêm nghiệm phù hợp bộ lọc
                    </p>
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="text-sm font-semibold text-accent underline cursor-pointer !min-h-0"
                    >
                      Bỏ bộ lọc
                    </button>
                  </div>
                ) : (
                  <div className="journey-timeline">
                    {entries.map(({ item }) => {
                      const isConfirming = confirmDeleteId === item.id;
                      const isDeleting = deletingId === item.id;
                      return (
                        <div key={item.id} className="journey-timeline-item">
                          <div
                            className="journey-timeline-dot"
                            aria-hidden="true"
                          />

                          <article className="journey-entry-card group">
                            <div className="journey-card-golden-rim" />

                            {/* Card Header */}
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent bg-accent-soft px-2.5 py-1 rounded-full border border-accent/20">
                                  <Flower2 className="w-3.5 h-3.5" />
                                  <span>{item.mood}</span>
                                </span>

                                {item.actionTitle && (
                                  <span className="text-xs text-muted bg-surface-soft px-2 py-0.5 rounded-md hidden sm:inline-block">
                                    Việc nhỏ: {item.actionTitle}
                                  </span>
                                )}

                                {item.actionDone && (
                                  <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
                                    <CheckCircle2
                                      className="h-3.5 w-3.5"
                                      aria-hidden="true"
                                    />
                                    <span>Đã hoàn thành</span>
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-medium text-muted flex items-center gap-1 mr-1 tabular-nums">
                                  <Calendar className="w-3.5 h-3.5 text-accent/80" />
                                  <span>{item.date}</span>
                                </span>

                                {onToggleFavorite && (
                                  <button
                                    type="button"
                                    aria-pressed={Boolean(item.starred)}
                                    aria-label={
                                      item.starred
                                        ? "Bỏ đánh dấu yêu thích"
                                        : "Đánh dấu yêu thích"
                                    }
                                    title={
                                      item.starred
                                        ? "Bỏ đánh dấu yêu thích"
                                        : "Đánh dấu yêu thích"
                                    }
                                    onClick={() =>
                                      void onToggleFavorite(item.id)
                                    }
                                    className={`journey-icon-btn ${item.starred ? "journey-icon-btn--starred" : ""}`}
                                  >
                                    <Star
                                      className={`h-4 w-4 ${item.starred ? "fill-current" : ""}`}
                                      aria-hidden="true"
                                    />
                                  </button>
                                )}

                                {onDeleteSignal && !isConfirming && (
                                  <button
                                    type="button"
                                    disabled={Boolean(deletingId)}
                                    aria-label={`Xóa lời chiêm nghiệm ngày ${item.date}`}
                                    title="Xóa lời chiêm nghiệm"
                                    onClick={() => setConfirmDeleteId(item.id)}
                                    className="journey-icon-btn hover:!text-danger"
                                  >
                                    <Trash2
                                      className="h-4 w-4"
                                      aria-hidden="true"
                                    />
                                  </button>
                                )}
                              </div>
                            </div>

                            {/* Poem Lines */}
                            <blockquote className="journey-entry-poem">
                              <p className="m-0">{item.poemLine1}</p>
                              <p className="m-0 mt-1">{item.poemLine2}</p>
                            </blockquote>

                            {/* User Note Toggle */}
                            {item.journal?.trim() && (
                              <JourneyNote
                                text={item.journal}
                                date={item.date}
                              />
                            )}

                            {/* Inline Delete Confirmation */}
                            {onDeleteSignal && isConfirming && (
                              <div
                                role="alertdialog"
                                aria-label="Xác nhận xóa lời chiêm nghiệm"
                                className="mt-3 rounded-xl border border-danger/30 bg-danger-soft p-3 text-xs space-y-2"
                              >
                                <p className="font-medium text-danger leading-relaxed">
                                  Xóa lời chiêm nghiệm này khỏi hành trình đã
                                  lưu?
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
                                    onClick={() =>
                                      void handleConfirmDelete(item.id)
                                    }
                                    className="rounded-lg bg-danger-action hover:bg-danger-action-hover px-2.5 py-1 text-xs font-semibold text-on-action cursor-pointer !min-h-0"
                                  >
                                    {isDeleting ? "Đang xóa…" : "Xác nhận xóa"}
                                  </button>
                                </div>
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => onGoToSignalResult(item.id)}
                              className="journey-view-btn group"
                              title="Mở lại toàn bộ bài chiêm nghiệm này"
                            >
                              <span>Mở lại lời gợi mở</span>
                              <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                            </button>
                          </article>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
};

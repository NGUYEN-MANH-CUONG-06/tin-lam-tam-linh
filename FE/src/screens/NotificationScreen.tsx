import { useEffect, useMemo, useState } from "react";
import {
  BellRing,
  CalendarDays,
  CalendarPlus,
  ChevronRight,
  Clock,
  Flower2,
  LogIn,
  MoonStar,
  Settings2,
  Sparkles,
  StickyNote,
} from "lucide-react";
import { loadPushKey } from "../data/pushService";
import {
  classifyUpcomingReminder,
  countUpcomingByCategory,
  filterUpcomingReminders,
  formatDaysAwayBadge,
  getNextLunarOccurrences,
  type ReminderCategory,
  type ReminderFilter,
} from "../data/notificationScreenHelpers";
import { isSessionCurrent } from "../lib/api";
import { reminderStatus, type Delivery } from "../lib/reminderStatus";
import { milestones, type Anniversary } from "../lib/memorialForm";
import type { useLunarSync } from "../hooks/useLunarSync";
import { useReminderOverview } from "../hooks/useReminderOverview";
import { useReminderSettings } from "../hooks/useReminderSettings";
import { MemorialPanel } from "../components/MemorialPanel";
import { Button } from "../components/ui/button";
import "../styles/NotificationScreen.css";

interface NotificationScreenProps {
  lunarSync: ReturnType<typeof useLunarSync>;
  currentUserEmail?: string;
  onBack: () => void;
  onGoToCalendar: () => void;
  onGoToLogin?: () => void;
  onGoToSettings?: () => void;
  onGoToGoodDays?: () => void;
}

const FILTER_OPTIONS: { id: ReminderFilter; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "lunar", label: "Sóc Vọng" },
  { id: "memorial", label: "Ngày giỗ" },
  { id: "note", label: "Ghi chú cá nhân" },
];

function renderCategoryIcon(category: ReminderCategory) {
  if (category === "memorial") {
    return <CalendarDays className="w-4 h-4" aria-hidden="true" />;
  }
  if (category === "note") {
    return <StickyNote className="w-4 h-4" aria-hidden="true" />;
  }
  return <MoonStar className="w-4 h-4" aria-hidden="true" />;
}

export function NotificationScreen({
  lunarSync,
  currentUserEmail,
  onBack,
  onGoToCalendar,
  onGoToLogin,
  onGoToSettings,
  onGoToGoodDays,
}: NotificationScreenProps) {
  const settings = useReminderSettings(currentUserEmail);
  const [delivery, setDelivery] = useState<Delivery | null>();
  const [filter, setFilter] = useState<ReminderFilter>("all");

  useEffect(() => {
    if (!currentUserEmail) return;
    let live = true;
    let seq = 0;
    const refresh = async () => {
      if (document.hidden) return;
      const request = ++seq;
      try {
        const result = await loadPushKey();
        if (live && request === seq && isSessionCurrent(result.generation)) {
          setDelivery(result.delivery ?? null);
        }
      } catch {
        if (live && request === seq) setDelivery(null);
      }
    };
    void refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      live = false;
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [currentUserEmail]);

  const { upcoming: local } = useReminderOverview(currentUserEmail);
  const [rows, setRows] = useState<Anniversary[]>([]);

  const nextLunar = useMemo(() => getNextLunarOccurrences(), []);
  const upcoming = useMemo(
    () =>
      [...local, ...milestones(rows)].sort((a, b) => a.daysAway - b.daysAway),
    [local, rows],
  );
  const counts = useMemo(() => countUpcomingByCategory(upcoming), [upcoming]);
  const filteredUpcoming = useMemo(
    () => filterUpcomingReminders(upcoming, filter),
    [upcoming, filter],
  );
  const activeCycleCount = (settings.firstDay ? 1 : 0) + (settings.fullMoon ? 1 : 0);
  const hasStatus = Boolean(lunarSync.status || lunarSync.pending.length > 0);

  return (
    <div className="screen-shell">
      <main className="page-container max-w-5xl">
        {/* Top Breadcrumb & Quick Actions */}
        <div className="notif-breadcrumb-row">
          <nav aria-label="Điều hướng" className="notif-breadcrumb">
            <button
              type="button"
              onClick={onBack}
              className="notif-breadcrumb-btn !min-h-0"
            >
              Góc cá nhân
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-subtle" aria-hidden="true" />
            <span className="text-accent font-medium">Nhắc lịch</span>
          </nav>

          <div className="notif-quick-links">
            {currentUserEmail && onGoToSettings && (
              <button
                type="button"
                onClick={onGoToSettings}
                className="notif-quick-btn !min-h-0"
              >
                <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cài đặt thông báo</span>
              </button>
            )}
            <button
              type="button"
              onClick={onGoToCalendar}
              className="notif-quick-btn !min-h-0"
            >
              <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Lịch văn hóa</span>
            </button>
          </div>
        </div>

        {/* Hero Section */}
        <section className="notif-hero">
          <div className="space-y-3">
            <span className="notif-eyebrow">
              <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
              Chuông nhắc nếp nhà · Giữ gìn đạo hiếu
            </span>

            <h1 className="page-title font-display text-2xl sm:text-3xl font-bold text-ink">
              Nhắc Lịch Văn Hóa &amp; Nếp Nhà
            </h1>

            <p className="text-xs sm:text-sm text-muted leading-relaxed max-w-2xl">
              “Chim có tổ, người có tông”. Đặt lời nhắc những dịp sóc vọng, ngày giỗ và dấu mốc cá
              nhân để gia đình chủ động chuẩn bị, gìn giữ nếp sinh hoạt văn hóa.
            </p>
          </div>

          <div className="notif-hero-stats">
            <div className="notif-stat-pill">
              <span className="notif-stat-label">Chu kỳ Sóc Vọng</span>
              <span className="notif-stat-value">Đang bật {activeCycleCount}/2</span>
            </div>
            <div className="notif-stat-pill">
              <span className="notif-stat-label">Ngày giỗ gia đình</span>
              <span className="notif-stat-value">
                {currentUserEmail ? `${rows.length} lịch giỗ` : "Đồng bộ khi đăng nhập"}
              </span>
            </div>
            <div className="notif-stat-pill">
              <span className="notif-stat-label">Trong 60 ngày tới</span>
              <span className="notif-stat-value">{upcoming.length} dấu mốc</span>
            </div>
          </div>
        </section>

        {/* Sync Status Banner */}
        <div
          role="status"
          aria-live="polite"
          className={hasStatus ? "notif-status-banner" : "sr-only"}
        >
          {lunarSync.status && (
            <p className="text-xs sm:text-sm text-ink">{lunarSync.status}</p>
          )}
          {lunarSync.pending.length > 0 && (
            <div className="notif-pending-actions">
              {lunarSync.pending.map((key) => (
                <button
                  key={key}
                  type="button"
                  className="notif-pending-btn !min-h-0"
                  disabled={lunarSync.busy}
                  onClick={() => void lunarSync.sync({ key, enabled: true })}
                >
                  Lưu nhắc {key === "firstDay" ? "Mùng Một" : "ngày Rằm"} vào tài khoản
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-6">
          {/* Section 1: Sóc Vọng Monthly Cycle */}
          <section id="inbox-lunar" tabIndex={-1} className="notif-card">
            <div className="notif-card-header">
              <div className="flex items-start gap-3 min-w-0">
                <div className="notif-icon-badge">
                  <Flower2 className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display font-bold text-base sm:text-lg text-ink">
                    Nhắc chu kỳ Sóc Vọng (Hàng tháng)
                  </h2>
                  <p className="text-xs text-muted mt-0.5 leading-relaxed">
                    {currentUserEmail
                      ? reminderStatus(delivery, "lunar")
                      : "Lựa chọn đang lưu tạm trên trình duyệt này. Đăng nhập để đồng bộ đa thiết bị và nhận nhắc tự động."}
                  </p>
                </div>
              </div>

              {!currentUserEmail && onGoToLogin && (
                <Button
                  type="button"
                  size="sm"
                  onClick={onGoToLogin}
                  className="!min-h-0 h-9 rounded-xl bg-action text-on-action hover:bg-action-hover text-xs font-semibold shrink-0"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Đăng nhập đồng bộ</span>
                </Button>
              )}

              {currentUserEmail && onGoToSettings && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onGoToSettings}
                  className="!min-h-0 h-9 rounded-xl border-line text-ink hover:border-accent/45 hover:text-accent text-xs font-semibold shrink-0"
                >
                  <Settings2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Cài đặt đẩy</span>
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Mùng Một (Lễ Sóc) */}
              <label
                className={`notif-toggle-card ${settings.firstDay ? "notif-toggle-card--active" : ""}`}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  disabled={lunarSync.busy}
                  checked={settings.firstDay}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked;
                    void lunarSync.sync({ key: "firstDay", enabled: checked });
                  }}
                />
                <div className="space-y-2.5">
                  <div className="notif-toggle-top">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="font-bold text-sm text-ink">
                        Mùng Một (Lễ Sóc)
                      </span>
                      <span
                        className={`notif-state-pill ${settings.firstDay ? "notif-state-pill--on" : "notif-state-pill--off"}`}
                      >
                        {settings.firstDay ? "Đang bật" : "Chưa bật"}
                      </span>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`notif-switch ${settings.firstDay ? "notif-switch--on" : ""}`}
                    />
                  </div>
                  <p className="text-xs text-muted leading-relaxed">
                    Nhắc thay chén nước thanh tịnh, thắp nén hương trầm cầu tháng mới bình an.
                  </p>
                </div>

                {nextLunar.firstDay && (
                  <div className="notif-next-chip">
                    <span className="text-subtle">Kỳ tới:</span>
                    <span className="font-semibold text-ink">
                      {nextLunar.firstDay.shortDate} ({nextLunar.firstDay.lunarLabel})
                    </span>
                    <span className="text-subtle">·</span>
                    <span className="font-semibold text-accent">
                      {nextLunar.firstDay.countdownLabel}
                    </span>
                  </div>
                )}
              </label>

              {/* Ngày Rằm (Lễ Vọng) */}
              <label
                className={`notif-toggle-card ${settings.fullMoon ? "notif-toggle-card--active" : ""}`}
              >
                <input
                  type="checkbox"
                  className="sr-only"
                  disabled={lunarSync.busy}
                  checked={settings.fullMoon}
                  onChange={(event) => {
                    const checked = event.currentTarget.checked;
                    void lunarSync.sync({ key: "fullMoon", enabled: checked });
                  }}
                />
                <div className="space-y-2.5">
                  <div className="notif-toggle-top">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                      <span className="font-bold text-sm text-ink">
                        Ngày Rằm (Lễ Vọng)
                      </span>
                      <span
                        className={`notif-state-pill ${settings.fullMoon ? "notif-state-pill--on" : "notif-state-pill--off"}`}
                      >
                        {settings.fullMoon ? "Đang bật" : "Chưa bật"}
                      </span>
                    </div>
                    <span
                      aria-hidden="true"
                      className={`notif-switch ${settings.fullMoon ? "notif-switch--on" : ""}`}
                    />
                  </div>
                  <p className="text-xs text-muted leading-relaxed">
                    Nhắc ngày trăng tròn sum họp gia đình, dâng hoa quả tươi và ăn bữa cơm chay nhẹ nhàng.
                  </p>
                </div>

                {nextLunar.fullMoon && (
                  <div className="notif-next-chip">
                    <span className="text-subtle">Kỳ tới:</span>
                    <span className="font-semibold text-ink">
                      {nextLunar.fullMoon.shortDate} ({nextLunar.fullMoon.lunarLabel})
                    </span>
                    <span className="text-subtle">·</span>
                    <span className="font-semibold text-accent">
                      {nextLunar.fullMoon.countdownLabel}
                    </span>
                  </div>
                )}
              </label>
            </div>
          </section>

          {/* Section 2: Memorial Anniversaries */}
          {currentUserEmail ? (
            <MemorialPanel
              status={reminderStatus(delivery, "memorial")}
              rows={rows}
              onRows={setRows}
            />
          ) : (
            <section
              id="inbox-memorial"
              tabIndex={-1}
              className="notif-card notif-memorial-guest"
            >
              <div className="flex items-start gap-3">
                <div className="notif-icon-badge">
                  <CalendarDays className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 space-y-1">
                  <h2 className="font-display font-bold text-base sm:text-lg text-ink">
                    Ngày giỗ gia đình
                  </h2>
                  <p className="text-xs sm:text-sm text-muted leading-relaxed">
                    Lưu trữ riêng tư lịch giỗ người thân, tự động quy đổi ngày hằng năm và nhắc
                    trước để gia đình chu toàn chuẩn bị.
                  </p>
                </div>
              </div>

              <div className="notif-memorial-features">
                <div className="notif-memorial-feature">
                  <MoonStar className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="text-xs">
                    <p className="font-bold text-ink">Âm lịch &amp; Dương lịch</p>
                    <p className="text-muted mt-0.5">
                      Hỗ trợ tháng nhuận và quy tắc xử lý tháng thiếu (29/28 ngày).
                    </p>
                  </div>
                </div>
                <div className="notif-memorial-feature">
                  <Sparkles className="w-4 h-4 text-gold shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="text-xs">
                    <p className="font-bold text-ink">Nhắc trước linh hoạt</p>
                    <p className="text-muted mt-0.5">
                      Tùy chọn nhắc trước 7, 3, 1 ngày hoặc đúng ngày giỗ.
                    </p>
                  </div>
                </div>
                <div className="notif-memorial-feature">
                  <Clock className="w-4 h-4 text-accent shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="text-xs">
                    <p className="font-bold text-ink">Chuẩn giờ Việt Nam (UTC+7)</p>
                    <p className="text-muted mt-0.5">
                      Đồng bộ an toàn trên tài khoản và đa thiết bị của bạn.
                    </p>
                  </div>
                </div>
              </div>

              {onGoToLogin && (
                <Button
                  type="button"
                  onClick={onGoToLogin}
                  className="!min-h-0 h-10 rounded-xl bg-action text-on-action hover:bg-action-hover text-xs sm:text-sm font-semibold px-4"
                >
                  <LogIn className="w-4 h-4" aria-hidden="true" />
                  <span>Đăng nhập để tạo lịch giỗ</span>
                </Button>
              )}
            </section>
          )}

          {/* Section 3: Upcoming 60 Days */}
          <section className="notif-card">
            <div className="notif-card-header">
              <div className="flex items-start gap-3 min-w-0">
                <div className="notif-icon-badge">
                  <Clock className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display font-bold text-base sm:text-lg text-ink">
                    Dấu Mốc Trong 60 Ngày Tới
                  </h2>
                  <p className="text-xs text-muted mt-0.5">
                    Tổng hợp tự động từ chu kỳ Sóc Vọng, ngày giỗ gia đình và ghi chú lịch cá nhân.
                  </p>
                </div>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="!min-h-0 h-9 rounded-xl border-line text-xs font-semibold shrink-0"
                onClick={onGoToCalendar}
              >
                Mở lịch văn hóa →
              </Button>
            </div>

            {upcoming.length > 0 && (
              <div className="notif-filter-bar" role="group" aria-label="Lọc dấu mốc">
                {FILTER_OPTIONS.map((option) => {
                  const active = filter === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setFilter(option.id)}
                      className={`notif-chip !min-h-0 ${active ? "notif-chip--active" : ""}`}
                    >
                      <span>{option.label}</span>
                      <span className={active ? "opacity-90" : "text-subtle"}>
                        ({counts[option.id]})
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {upcoming.length === 0 ? (
              <div className="notif-empty-box">
                <p className="text-xs sm:text-sm text-muted leading-relaxed">
                  Chưa có lời nhắc nào trong 60 ngày tới. Bạn có thể bật nhắc Sóc Vọng ở phía trên,
                  lập kế hoạch ngày dự định hoặc khám phá lịch văn hóa.
                </p>
                <div className="flex flex-wrap gap-2">
                  {onGoToGoodDays && (
                    <Button
                      type="button"
                      size="sm"
                      onClick={onGoToGoodDays}
                      className="!min-h-0 h-9 rounded-xl bg-action text-on-action hover:bg-action-hover text-xs font-semibold"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Lập kế hoạch ngày dự định</span>
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onGoToCalendar}
                    className="!min-h-0 h-9 rounded-xl border-line text-xs font-semibold"
                  >
                    Xem lịch văn hóa
                  </Button>
                </div>
              </div>
            ) : filteredUpcoming.length === 0 ? (
              <div className="notif-empty-box">
                <p className="text-xs sm:text-sm text-muted">
                  Chưa có dấu mốc nào thuộc nhóm đã chọn trong 60 ngày tới.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setFilter("all")}
                  className="!min-h-0 h-9 rounded-xl border-line text-xs font-semibold"
                >
                  Xem tất cả dấu mốc
                </Button>
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {filteredUpcoming.map((item) => {
                  const meta = classifyUpcomingReminder(item);
                  const badge = formatDaysAwayBadge(item.daysAway);
                  return (
                    <li key={item.id} className="notif-milestone-row">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className={`notif-cat-icon notif-cat-badge--${meta.category}`}>
                          {renderCategoryIcon(meta.category)}
                        </div>
                        <div className="min-w-0 [overflow-wrap:anywhere]">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-ink text-sm">{item.title}</p>
                            <span className={`notif-cat-badge notif-cat-badge--${meta.category}`}>
                              {meta.label}
                            </span>
                          </div>
                          <p className="text-xs text-muted mt-0.5">
                            {item.date.toLocaleDateString("vi-VN", {
                              weekday: "short",
                              day: "2-digit",
                              month: "2-digit",
                              year: "numeric",
                            })}
                          </p>
                        </div>
                      </div>

                      <span className={`notif-countdown notif-countdown--${badge.tone}`}>
                        {badge.label}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

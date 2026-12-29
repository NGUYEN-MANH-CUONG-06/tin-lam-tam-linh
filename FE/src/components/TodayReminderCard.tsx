import { CalendarDays, ArrowRight } from "lucide-react";
import { useReminderOverview } from "../hooks/useReminderOverview";
import { inferReminderKind } from "../data/todayHomeData";

interface TodayReminderCardProps {
  email?: string;
  accountId?: string;
  onOpenReminders: () => void;
}

const KIND_LABELS = {
  memorial: "Ngày giỗ",
  lunar: "Âm lịch",
  note: "Ghi chú",
} as const;

export function TodayReminderCard({
  email,
  accountId,
  onOpenReminders,
}: TodayReminderCardProps) {
  const { upcoming } = useReminderOverview(email, accountId, 7);

  if (upcoming.length === 0) return null;

  return (
    <section
      aria-labelledby="today-reminder-title"
      className="tltl-reminder-card"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="tltl-reminder-icon" aria-hidden="true">
            <CalendarDays className="h-4 w-4" />
          </span>
          <div>
            <h2 id="today-reminder-title" className="font-display text-lg sm:text-xl font-semibold text-ink">
              Những ngày bạn muốn nhớ
            </h2>
            <p className="text-xs text-muted">
              Tổng hợp trong 7 ngày tới từ Lịch giỗ, Mùng 1 / Rằm và ghi chú cá nhân
            </p>
          </div>
        </div>

        <button
          type="button"
          className="tltl-btn-secondary"
          onClick={onOpenReminders}
        >
          <span>
            {upcoming.length > 3
              ? `Xem tất cả ${upcoming.length} lời nhắc`
              : "Quản lý nhắc lịch"}
          </span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <ul className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
        {upcoming.slice(0, 3).map((item) => {
          const kind = inferReminderKind(item);
          const countdown =
            item.daysAway === 0
              ? "Hôm nay"
              : item.daysAway === 1
                ? "Ngày mai"
                : `Còn ${item.daysAway} ngày`;
          return (
            <li key={item.id} className="tltl-reminder-item">
              <div className="flex items-center justify-between gap-2">
                <span className={`tltl-reminder-kind tltl-reminder-kind--${kind}`}>
                  {KIND_LABELS[kind]}
                </span>
                <span className={`text-xs font-semibold ${item.daysAway === 0 ? "text-accent" : "text-muted"}`}>
                  {countdown}
                </span>
              </div>
              <p className="mt-2 font-semibold text-ink leading-snug">
                {item.title}
              </p>
              <p className="mt-1 text-xs text-muted">
                {item.date.toLocaleDateString("vi-VN")}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

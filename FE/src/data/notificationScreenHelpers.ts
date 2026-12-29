import { getReliableLunarDate } from "./calendarData";
import type { UpcomingReminder } from "./reminderData";

export type ReminderCategory = "lunar" | "memorial" | "note";
export type ReminderFilter = "all" | ReminderCategory;

export interface ReminderCategoryMeta {
  category: ReminderCategory;
  label: string;
}

export interface NextLunarOccurrence {
  date: Date;
  displayDate: string;
  shortDate: string;
  lunarLabel: string;
  daysAway: number;
  countdownLabel: string;
}

export interface NextLunarOccurrences {
  firstDay: NextLunarOccurrence | null;
  fullMoon: NextLunarOccurrence | null;
}

export interface DaysAwayBadgeMeta {
  label: string;
  tone: "accent" | "gold" | "muted";
}

export function formatDaysAwayBadge(daysAway: number): DaysAwayBadgeMeta {
  if (daysAway <= 0) {
    return { label: "Hôm nay", tone: "accent" };
  }
  if (daysAway === 1) {
    return { label: "Ngày mai", tone: "gold" };
  }
  if (daysAway <= 7) {
    return { label: `Còn ${daysAway} ngày`, tone: "gold" };
  }
  return { label: `Còn ${daysAway} ngày`, tone: "muted" };
}

export function classifyUpcomingReminder(
  item: Pick<UpcomingReminder, "id" | "kind">,
): ReminderCategoryMeta {
  if (item.kind === "memorial" || item.id.startsWith("memorial:")) {
    return { category: "memorial", label: "Ngày giỗ" };
  }
  if (item.kind === "note" || item.id.startsWith("note:")) {
    return { category: "note", label: "Ghi chú cá nhân" };
  }
  return { category: "lunar", label: "Sóc Vọng" };
}

export function filterUpcomingReminders<
  T extends Pick<UpcomingReminder, "id" | "kind">,
>(items: T[], filter: ReminderFilter): T[] {
  if (filter === "all") return items;
  return items.filter(
    (item) => classifyUpcomingReminder(item).category === filter,
  );
}

export function countUpcomingByCategory<
  T extends Pick<UpcomingReminder, "id" | "kind">,
>(items: T[]): Record<ReminderFilter, number> {
  const counts: Record<ReminderFilter, number> = {
    all: items.length,
    lunar: 0,
    memorial: 0,
    note: 0,
  };
  for (const item of items) {
    counts[classifyUpcomingReminder(item).category] += 1;
  }
  return counts;
}

export function getNextLunarOccurrences(
  referenceDate: Date = new Date(),
): NextLunarOccurrences {
  const vn = new Date(referenceDate.getTime() + 7 * 3600000);
  // Local noon represents the Vietnamese calendar label matching reminderData.ts.
  const today = new Date(
    vn.getUTCFullYear(),
    vn.getUTCMonth(),
    vn.getUTCDate(),
    12,
  );

  let firstDay: NextLunarOccurrence | null = null;
  let fullMoon: NextLunarOccurrence | null = null;

  for (let offset = 0; offset <= 35; offset += 1) {
    const date = new Date(today);
    date.setDate(today.getDate() + offset);

    const day = date.getDate();
    const month = date.getMonth() + 1;
    const year = date.getFullYear();
    const lunar = getReliableLunarDate(day, month, year);

    const dd = String(day).padStart(2, "0");
    const mm = String(month).padStart(2, "0");
    const shortDate = `${dd}/${mm}`;
    const displayDate = `${dd}/${mm}/${year}`;
    const countdownLabel = formatDaysAwayBadge(offset).label;

    if (!firstDay && lunar.isFirstDay) {
      firstDay = {
        date,
        displayDate,
        shortDate,
        lunarLabel: `Mùng 1 tháng ${lunar.lunarMonth}${lunar.isLeapMonth ? " nhuận" : ""}`,
        daysAway: offset,
        countdownLabel,
      };
    }

    if (!fullMoon && lunar.isFullMoon) {
      fullMoon = {
        date,
        displayDate,
        shortDate,
        lunarLabel: `Rằm tháng ${lunar.lunarMonth}${lunar.isLeapMonth ? " nhuận" : ""}`,
        daysAway: offset,
        countdownLabel,
      };
    }

    if (firstDay && fullMoon) break;
  }

  return { firstDay, fullMoon };
}

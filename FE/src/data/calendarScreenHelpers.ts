import { CalendarEventItem, getReliableLunarDate } from "./calendarData";

export type CalendarFilterType = "all" | "custom" | "festival" | "personal";

/**
 * Chỉ trả về tên tiết khí vào đúng ngày giao tiết (khác với ngày dân sự trước đó),
 * tránh lặp tên cùng một tiết khí ở tất cả các ô còn lại trong tháng.
 */
export function getSolarTermTransitionLabel(
  day: number,
  month: number,
  year: number,
): string | undefined {
  const currentTerm = getReliableLunarDate(day, month, year).solarTerm;
  if (!currentTerm) return undefined;

  const prevDate = new Date(year, month - 1, day - 1);
  const prevTerm = getReliableLunarDate(
    prevDate.getDate(),
    prevDate.getMonth() + 1,
    prevDate.getFullYear(),
  ).solarTerm;

  return currentTerm !== prevTerm ? currentTerm : undefined;
}

/**
 * Kiểm tra ô ngày trên lưới lịch có khớp bộ lọc đang chọn hay không.
 */
export function matchesCalendarFilter(
  dayEvents: Pick<CalendarEventItem, "type">[],
  hasPersonal: boolean,
  filter: CalendarFilterType,
): boolean {
  if (filter === "all") return true;
  if (filter === "personal") {
    return hasPersonal || dayEvents.some((event) => event.type === "personal");
  }
  return dayEvents.some((event) => event.type === filter);
}

function normalizeVietnameseText(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim();
}

const RITUAL_BRIDGE_PATTERN = /\b(ram|mung|soc|vong|gio|tet)\b/;

/**
 * Điều hướng ngữ cảnh ở trang chi tiết sự kiện theo bản chất thực của sự kiện API
 * thay vì so khớp cứng với các ID tĩnh cũ.
 */
export function getEventContextBridgeKind(
  event: Pick<CalendarEventItem, "type" | "title">,
): "rituals" | "explore" | "home" {
  const normalizedTitle = normalizeVietnameseText(event.title || "");
  if (event.type === "custom" || RITUAL_BRIDGE_PATTERN.test(normalizedTitle)) {
    return "rituals";
  }
  if (event.type === "festival") {
    return "explore";
  }
  return "home";
}

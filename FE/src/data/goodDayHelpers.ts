import { CalendarEventItem, getReliableLunarDate } from "./calendarData";
import type { RemoteContentItem } from "./contentService";

export interface PlanPreset {
  id: string;
  label: string;
  defaultTitle: string;
  defaultNote: string;
}

export const PLAN_PRESETS: PlanPreset[] = [
  {
    id: "gia-tien",
    label: "Cúng gia tiên",
    defaultTitle: "Lễ cúng gia tiên tại nhà",
    defaultNote:
      "Lau dọn bàn thờ thanh tịnh, chuẩn bị nước sạch, hoa tươi, trái cây theo mùa và hương mộc.",
  },
  {
    id: "ram-mung-1",
    label: "Lễ Rằm / Mùng 1",
    defaultTitle: "Chuẩn bị lễ Rằm / Mùng Một",
    defaultNote:
      "Chuẩn bị lễ vật mộc mạc, giữ không gian yên tĩnh và dành chút thời gian tưởng nhớ tổ tiên.",
  },
  {
    id: "hop-mat",
    label: "Họp mặt gia đình",
    defaultTitle: "Họp mặt & bữa cơm gia đình",
    defaultNote:
      "Nhắn tin xác nhận giờ giấc với người thân, lên thực đơn ấm cúng và sắp xếp chỗ ngồi.",
  },
  {
    id: "khai-truong",
    label: "Khai trương / Mở việc",
    defaultTitle: "Mở việc / Khởi sự kế hoạch mới",
    defaultNote:
      "Rà soát đầu việc cần chuẩn bị trước ngày bắt đầu, thông báo lịch hẹn và giữ tâm thế vững vàng.",
  },
  {
    id: "ve-que",
    label: "Về quê / Tảo mộ",
    defaultTitle: "Về quê thăm gia đình & tảo mộ",
    defaultNote:
      "Kiểm tra lịch trình di chuyển, chuẩn bị hoa quả và vật dụng dọn dẹp gọn gàng.",
  },
];

export interface ParsedDateInput {
  year: number;
  month: number;
  day: number;
  date: Date;
}

export function formatDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function parseDateInputValue(value: string): ParsedDateInput | null {
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return { year, month, day, date };
}

export function findNextLunarMilestone(
  fromDate: Date,
  targetLunarDay: 1 | 15,
  maxDays = 40,
): Date {
  for (let offset = 0; offset <= maxDays; offset += 1) {
    const candidate = new Date(
      fromDate.getFullYear(),
      fromDate.getMonth(),
      fromDate.getDate() + offset,
    );
    const lunar = getReliableLunarDate(
      candidate.getDate(),
      candidate.getMonth() + 1,
      candidate.getFullYear(),
    );
    if (lunar.lunarDay === targetLunarDay) {
      return candidate;
    }
  }
  return new Date(
    fromDate.getFullYear(),
    fromDate.getMonth(),
    fromDate.getDate(),
  );
}

export function getUpcomingWeekendDate(fromDate: Date): Date {
  const dow = fromDate.getDay();
  const daysUntilSaturday = dow === 0 || dow === 6 ? 0 : 6 - dow;
  return new Date(
    fromDate.getFullYear(),
    fromDate.getMonth(),
    fromDate.getDate() + daysUntilSaturday,
  );
}

export interface QuickDateOption {
  key: "today" | "weekend" | "first-day" | "full-moon";
  label: string;
  value: string;
  displayDate: string;
}

export function buildQuickDateOptions(fromDate: Date): QuickDateOption[] {
  const todayDate = new Date(
    fromDate.getFullYear(),
    fromDate.getMonth(),
    fromDate.getDate(),
  );
  const weekendDate = getUpcomingWeekendDate(todayDate);
  const firstDayDate = findNextLunarMilestone(todayDate, 1);
  const fullMoonDate = findNextLunarMilestone(todayDate, 15);

  const toOption = (
    key: QuickDateOption["key"],
    label: string,
    date: Date,
  ): QuickDateOption => ({
    key,
    label,
    value: formatDateInputValue(date),
    displayDate: `${date.getDate()}/${date.getMonth() + 1}`,
  });

  return [
    toOption("today", "Hôm nay", todayDate),
    toOption("weekend", "Cuối tuần này", weekendDate),
    toOption("first-day", "Mùng 1 tới", firstDayDate),
    toOption("full-moon", "Rằm tới", fullMoonDate),
  ];
}

export function getDayCountdownLabel(
  day: number,
  month: number,
  year: number,
  referenceDate = new Date(),
): { label: string; isPast: boolean; diffDays: number } {
  const targetUtc = Date.UTC(year, month - 1, day);
  const refUtc = Date.UTC(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate(),
  );
  const diffDays = Math.round((targetUtc - refUtc) / 86400000);

  if (diffDays === 0) {
    return { label: "Hôm nay", isPast: false, diffDays };
  }
  if (diffDays === 1) {
    return { label: "Ngày mai", isPast: false, diffDays };
  }
  if (diffDays > 1) {
    return { label: `Còn ${diffDays} ngày`, isPast: false, diffDays };
  }
  return {
    label: `Đã qua ${Math.abs(diffDays)} ngày`,
    isPast: true,
    diffDays,
  };
}

export interface MatchingCulturalEvent {
  id: string;
  title: string;
  typeLabel: string;
  kind: "custom" | "festival";
}

export function getMatchingCulturalEventsForDate(
  day: number,
  month: number,
  year: number,
  remoteEvents: RemoteContentItem[],
): MatchingCulturalEvent[] {
  const lunar = getReliableLunarDate(day, month, year);
  const matches: MatchingCulturalEvent[] = [];

  for (const item of remoteEvents) {
    if (item.verified !== true) continue;
    const eventDay = Number(item.day);
    const eventMonth = Number(item.month);
    if (!Number.isInteger(eventDay) || !Number.isInteger(eventMonth)) continue;

    const calendar = item.calendar === "SOLAR" ? "SOLAR" : "LUNAR";
    const isMatch =
      calendar === "SOLAR"
        ? day === eventDay && month === eventMonth
        : !lunar.isLeapMonth &&
          lunar.lunarDay === eventDay &&
          lunar.lunarMonth === eventMonth;

    if (!isMatch) continue;
    const typeLabel = String(item.typeLabel || "Sự kiện văn hóa");
    const lowered = typeLabel.toLowerCase();
    const isCustom =
      lowered.includes("phong tục") || lowered.includes("nếp nhà");

    matches.push({
      id: `api:${item.id}:${year}:${month}:${day}`,
      title: String(item.title || "Sự kiện văn hóa"),
      typeLabel,
      kind: isCustom ? "custom" : "festival",
    });
  }

  if (lunar.isFirstDay) {
    matches.push({
      id: `custom:soc:${year}:${month}:${day}`,
      title: `Ngày Sóc (Mùng 1 tháng ${lunar.lunarMonth} Âm lịch)`,
      typeLabel: "Phong tục nếp nhà",
      kind: "custom",
    });
  } else if (lunar.isFullMoon) {
    matches.push({
      id: `custom:vong:${year}:${month}:${day}`,
      title: `Ngày Vọng (Rằm tháng ${lunar.lunarMonth} Âm lịch)`,
      typeLabel: "Phong tục nếp nhà",
      kind: "custom",
    });
  }

  return matches;
}

export function sortPlannedNotes(
  notes: CalendarEventItem[],
  referenceDate = new Date(),
): { upcoming: CalendarEventItem[]; past: CalendarEventItem[] } {
  const decorated = notes.map((item) => ({
    item,
    diffDays: getDayCountdownLabel(
      item.day,
      item.month,
      item.year,
      referenceDate,
    ).diffDays,
  }));

  const upcoming = decorated
    .filter((entry) => entry.diffDays >= 0)
    .sort(
      (a, b) =>
        a.diffDays - b.diffDays ||
        a.item.title.localeCompare(b.item.title, "vi"),
    )
    .map((entry) => entry.item);

  const past = decorated
    .filter((entry) => entry.diffDays < 0)
    .sort(
      (a, b) =>
        b.diffDays - a.diffDays ||
        a.item.title.localeCompare(b.item.title, "vi"),
    )
    .map((entry) => entry.item);

  return { upcoming, past };
}

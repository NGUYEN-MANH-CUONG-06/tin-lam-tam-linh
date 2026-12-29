export type CalendarSystemFilter = "all" | "LUNAR" | "SOLAR";

export type CalendarRegionFilter =
  | "all"
  | "NORTH"
  | "CENTRAL"
  | "SOUTH"
  | "NATIONWIDE";

export type CalendarSortMode = "default" | "chronological";

export type CalendarAdminRow = {
  calendar?: unknown;
  day?: unknown;
  month?: unknown;
  region?: unknown;
  title?: unknown;
  category?: unknown;
  source?: unknown;
};

export type CalendarDateBadge = {
  isLunar: boolean;
  dateLabel: string;
  calendarLabel: string;
  compactLabel: string;
};

function formatDatePart(value: unknown): { text: string; num: number } {
  const num = Number(value);
  if (
    value === null ||
    value === undefined ||
    value === "" ||
    !Number.isFinite(num) ||
    num <= 0
  ) {
    return { text: "—", num: 99 };
  }
  const intVal = Math.trunc(num);
  return { text: String(intVal).padStart(2, "0"), num: intVal };
}

export function formatCalendarDateBadge(
  calendar: unknown,
  day: unknown,
  month: unknown,
): CalendarDateBadge {
  const isLunar = String(calendar || "").toUpperCase() === "LUNAR";
  const dayPart = formatDatePart(day);
  const monthPart = formatDatePart(month);
  const dateLabel = `${dayPart.text}/${monthPart.text}`;
  const calendarLabel = isLunar ? "Âm lịch" : "Dương lịch";
  return {
    isLunar,
    dateLabel,
    calendarLabel,
    compactLabel: `${dateLabel} ${calendarLabel}`,
  };
}

export function normalizeCalendarRegion(
  region: unknown,
): Exclude<CalendarRegionFilter, "all"> {
  const reg = String(region || "").toUpperCase();
  if (reg.includes("NORTH") || reg.includes("BẮC")) return "NORTH";
  if (reg.includes("CENTRAL") || reg.includes("TRUNG")) return "CENTRAL";
  if (reg.includes("SOUTH") || reg.includes("NAM")) return "SOUTH";
  return "NATIONWIDE";
}

export function getCalendarRegionFilterLabel(
  region: CalendarRegionFilter,
): string {
  const labels: Record<CalendarRegionFilter, string> = {
    all: "Tất cả vùng",
    NORTH: "Miền Bắc",
    CENTRAL: "Miền Trung",
    SOUTH: "Miền Nam",
    NATIONWIDE: "Toàn quốc",
  };
  return labels[region] || "Toàn quốc";
}

export function getCalendarSystemFilterLabel(
  system: CalendarSystemFilter,
): string {
  const labels: Record<CalendarSystemFilter, string> = {
    all: "Tất cả lịch",
    LUNAR: "Âm lịch",
    SOLAR: "Dương lịch",
  };
  return labels[system] || "Tất cả lịch";
}

export function countCalendarSystems(rows: CalendarAdminRow[]): {
  all: number;
  lunar: number;
  solar: number;
} {
  let lunar = 0;
  for (const row of rows) {
    if (String(row.calendar || "").toUpperCase() === "LUNAR") {
      lunar += 1;
    }
  }
  const all = rows.length;
  return { all, lunar, solar: all - lunar };
}

export function filterAndSortCalendarRows<T extends CalendarAdminRow>(
  rows: T[],
  options: {
    calendarSystem: CalendarSystemFilter;
    region: CalendarRegionFilter;
    sortMode: CalendarSortMode;
  },
): T[] {
  const filtered = rows.filter((row) => {
    if (options.calendarSystem !== "all") {
      const isLunar = String(row.calendar || "").toUpperCase() === "LUNAR";
      if (options.calendarSystem === "LUNAR" && !isLunar) return false;
      if (options.calendarSystem === "SOLAR" && isLunar) return false;
    }
    if (options.region !== "all") {
      if (normalizeCalendarRegion(row.region) !== options.region) {
        return false;
      }
    }
    return true;
  });

  if (options.sortMode !== "chronological") {
    return filtered;
  }

  return [...filtered].sort((a, b) => {
    const aMonth = formatDatePart(a.month).num;
    const bMonth = formatDatePart(b.month).num;
    if (aMonth !== bMonth) return aMonth - bMonth;

    const aDay = formatDatePart(a.day).num;
    const bDay = formatDatePart(b.day).num;
    if (aDay !== bDay) return aDay - bDay;

    const aIsLunar = String(a.calendar || "").toUpperCase() === "LUNAR" ? 0 : 1;
    const bIsLunar = String(b.calendar || "").toUpperCase() === "LUNAR" ? 0 : 1;
    if (aIsLunar !== bIsLunar) return aIsLunar - bIsLunar;

    return String(a.title || "").localeCompare(String(b.title || ""), "vi");
  });
}

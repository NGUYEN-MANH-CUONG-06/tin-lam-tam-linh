export type YearlyPillarId =
  | "work"
  | "relationships"
  | "selfcare"
  | "kindness";

export interface YearlyPillar {
  id: YearlyPillarId;
  title: string;
  description: string;
}

export interface YearlyReadingSection {
  title: string;
  body: string;
}

export interface YearlyReadingItem {
  id: string;
  year: number;
  sections: YearlyReadingSection[];
  disclaimer: string;
}

export interface YearlyUsageSnapshot {
  successfulUsed: number;
  inProgress: number;
  successfulRemaining: number;
  successfulLimit: number;
  attemptsUsed: number;
  attemptsRemaining: number;
  providerAttemptLimit: number;
  nextUsableAt: string | null;
}

export interface MembershipPlanSummary {
  term: string;
  name: string;
  price: number;
  originalPrice: number;
  months: number;
}

// Khớp với 4 phần trong prompt ở BE/src/services/horoscope.service.js.
export const YEARLY_PILLARS: ReadonlyArray<YearlyPillar> = [
  {
    id: "work",
    title: "Học tập & Công việc",
    description:
      "Gợi mở nhịp ưu tiên, kỹ năng cần bồi đắp và những bước kế hoạch thực tế.",
  },
  {
    id: "relationships",
    title: "Quan hệ & Gia đạo",
    description:
      "Soi chiếu cách lắng nghe, chia sẻ và giữ sự gắn kết với gia đình, người thân.",
  },
  {
    id: "selfcare",
    title: "Chăm sóc bản thân",
    description:
      "Nhìn lại nhịp nghỉ ngơi, cân bằng tinh thần và thói quen chăm sóc sức khỏe.",
  },
  {
    id: "kindness",
    title: "Việc thiện & Lối sống",
    description:
      "Nuôi dưỡng lòng biết ơn và những đóng góp nhỏ, thiết thực mỗi ngày.",
  },
];

export function getQuickYears(baseYear: number): number[] {
  const safeBase = Number.isFinite(baseYear)
    ? Math.trunc(baseYear)
    : new Date().getUTCFullYear();
  const clampedCurrent = Math.min(2100, Math.max(2000, safeBase));
  const clampedNext = Math.min(2100, Math.max(2000, clampedCurrent + 1));
  return clampedNext === clampedCurrent
    ? [clampedCurrent]
    : [clampedCurrent, clampedNext];
}

export function isYearlyQuotaExhausted(usage: YearlyUsageSnapshot): boolean {
  return usage.successfulRemaining <= 0 || usage.attemptsRemaining <= 0;
}

export function formatHoroscopeVnd(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return "";
  try {
    return `${new Intl.NumberFormat("vi-VN").format(Math.round(amount))}đ`;
  } catch {
    return "";
  }
}

export function formatHoroscopeDate(
  iso?: string | null,
  withTime = false,
): string {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  try {
    return new Intl.DateTimeFormat("vi-VN", {
      timeZone: "Asia/Ho_Chi_Minh",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    }).format(parsed);
  } catch {
    return "";
  }
}

export function formatYearlyReadingShareText(
  reading: YearlyReadingItem,
): string {
  const lines = [`Chiêm nghiệm theo năm ${reading.year}`, ""];

  reading.sections.forEach((section, index) => {
    lines.push(`${index + 1}. ${section.title.trim()}`);
    lines.push(section.body.trim());
    lines.push("");
  });

  if (reading.disclaimer?.trim()) {
    lines.push(`Lưu ý: ${reading.disclaimer.trim()}`);
  }

  lines.push("Nguồn: Tin Lắm Tâm Linh — Không gian chiêm nghiệm văn hóa.");

  return lines.join("\n").trim();
}

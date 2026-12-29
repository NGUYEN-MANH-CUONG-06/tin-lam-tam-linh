export type SignalStatusMap = Record<
  "DRAFT" | "IN_REVIEW" | "APPROVED" | "PUBLISHED" | "HIDDEN" | "REVOKED",
  number
>;

export type SignalHeatmapTier = "empty" | "tier-1" | "tier-2" | "tier-3";

function safeCount(value: unknown): number {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? Math.trunc(num) : 0;
}

export function getSignalHeatmapTier(count: number): SignalHeatmapTier {
  const n = safeCount(count);
  if (n <= 0) return "empty";
  if (n === 1) return "tier-1";
  if (n === 2) return "tier-2";
  return "tier-3";
}

export function sumSignalStatusCounts(
  statuses?: Partial<SignalStatusMap> | null,
): number {
  if (!statuses) return 0;
  return (
    safeCount(statuses.DRAFT) +
    safeCount(statuses.IN_REVIEW) +
    safeCount(statuses.APPROVED) +
    safeCount(statuses.PUBLISHED) +
    safeCount(statuses.HIDDEN) +
    safeCount(statuses.REVOKED)
  );
}

export function formatSignalDraftCardSummary(
  statuses?: Partial<SignalStatusMap> | null,
): string {
  const parts = [`${safeCount(statuses?.DRAFT)} bản nháp`];
  const approved = safeCount(statuses?.APPROVED);
  const hidden = safeCount(statuses?.HIDDEN);
  const revoked = safeCount(statuses?.REVOKED);
  if (approved > 0) parts.push(`${approved} đã duyệt chờ công khai`);
  if (hidden > 0) parts.push(`${hidden} đã ẩn`);
  if (revoked > 0) parts.push(`${revoked} thu hồi cũ`);
  return parts.join(" · ");
}

export function formatSignalResultRange(
  page: number,
  pageSize: number,
  total: number,
  visibleCount: number,
): string {
  if (total <= 0 || visibleCount <= 0) return "0 mục";
  const start = (Math.max(1, page) - 1) * Math.max(1, pageSize) + 1;
  const end = Math.min(total, start + visibleCount - 1);
  return `Hiển thị ${start.toLocaleString("vi-VN")}–${end.toLocaleString("vi-VN")} / ${total.toLocaleString("vi-VN")} mục`;
}

export function formatEmptyCreateLabel(
  mood: string,
  contextKey: string,
  moodLabel: string,
  contextLabel: string,
): string {
  const hasMood = Boolean(mood && mood !== "all");
  const hasContext = Boolean(contextKey && contextKey !== "all");
  if (hasMood && hasContext) return `Soạn cho [${moodLabel} · ${contextLabel}]`;
  if (hasMood) return `Soạn cho cảm xúc ${moodLabel}`;
  if (hasContext) return `Soạn cho ngữ cảnh ${contextLabel}`;
  return "Soạn lời chiêm nghiệm mới";
}

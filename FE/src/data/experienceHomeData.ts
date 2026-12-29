import type { XinXamAvailability } from "./reflectionService";

export interface XamStatusBadge {
  tone: "ready" | "pending";
  label: string;
}

export function formatXamAvailabilityBadge(
  availability: XinXamAvailability | null,
): XamStatusBadge | null {
  if (!availability) return null;
  if (availability.available && availability.count > 0) {
    return {
      tone: "ready",
      label: `Sẵn sàng · ${availability.count} thẻ`,
    };
  }
  return {
    tone: "pending",
    label: "Đang cập nhật kho thẻ",
  };
}

export function formatPersonalSavedHint(
  kind: "wish" | "xam",
  count: number,
): string | null {
  if (!Number.isFinite(count) || count <= 0) return null;
  const safeCount = Math.floor(count);
  if (kind === "wish") return `Đã lưu ${safeCount} lời nguyện`;
  return `Đã lưu ${safeCount} quẻ xăm`;
}

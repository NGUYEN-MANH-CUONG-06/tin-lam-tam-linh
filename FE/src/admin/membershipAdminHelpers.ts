export type MembershipPlanCode = "TAM_AN_MONTHLY" | "TAM_AN_YEARLY";

export type MembershipStatusCode = "ACTIVE" | "EXPIRED" | "CANCELLED";

export type MembershipRemainingBadge = {
  label: string;
  tone: "ok" | "soon" | "expired";
} | null;

const DAY_MS = 24 * 60 * 60 * 1000;

export function formatMembershipPlanName(
  code: string | null | undefined,
  fallbackName?: string | null,
): string {
  const normalized = String(code || "").trim().toUpperCase();
  if (normalized === "TAM_AN_MONTHLY") return "Tâm An tháng";
  if (normalized === "TAM_AN_YEARLY") return "Tâm An năm";
  return (
    String(fallbackName || "").trim() ||
    String(code || "").trim() ||
    "Gói hội viên"
  );
}

export function formatMembershipProvider(
  provider: string | null | undefined,
): string {
  const raw = String(provider || "").trim();
  if (!raw) return "Hệ thống";
  const upper = raw.toUpperCase();
  const labels: Record<string, string> = {
    ADMIN_MANUAL: "Admin cấp thủ công",
    SEPAY: "SePay",
    VNPAY: "VNPay",
    MOMO: "MoMo",
    STRIPE: "Stripe",
  };
  return labels[upper] || raw;
}

export function defaultDaysForPlan(planCode: MembershipPlanCode): number {
  return planCode === "TAM_AN_YEARLY" ? 365 : 30;
}

export function shouldSyncDaysOnPlanChange(
  currentDays: string,
  prevPlan: MembershipPlanCode,
): boolean {
  const trimmed = currentDays.trim();
  if (!trimmed) return true;
  return Number(trimmed) === defaultDaysForPlan(prevPlan);
}

export function getMembershipRemainingBadge(
  status: MembershipStatusCode,
  expiresAt: string | null,
  now = new Date(),
): MembershipRemainingBadge {
  if (status !== "ACTIVE" || !expiresAt) return null;
  const expires = new Date(expiresAt);
  if (Number.isNaN(expires.getTime())) return null;
  const diffMs = expires.getTime() - now.getTime();
  if (diffMs <= 0) {
    return { label: "Đã quá hạn", tone: "expired" };
  }
  const daysLeft = Math.ceil(diffMs / DAY_MS);
  return {
    label: `Còn ${daysLeft} ngày`,
    tone: daysLeft <= 7 ? "soon" : "ok",
  };
}

export function formatMembershipResultRange(
  page: number,
  pageSize: number,
  total: number,
  visibleCount: number,
): string {
  if (total <= 0 || visibleCount <= 0) return "0 hội viên";
  const start = (Math.max(1, page) - 1) * Math.max(1, pageSize) + 1;
  const end = Math.min(total, start + visibleCount - 1);
  return `Hiển thị ${start.toLocaleString("vi-VN")}–${end.toLocaleString("vi-VN")} / ${total.toLocaleString("vi-VN")} hội viên`;
}

export function getMembershipStatusFilterLabel(status: string): string {
  const labels: Record<string, string> = {
    ALL: "Tất cả trạng thái",
    ACTIVE: "Đang hiệu lực",
    EXPIRED: "Hết hạn",
    CANCELLED: "Đã hủy",
  };
  return labels[status] || status;
}

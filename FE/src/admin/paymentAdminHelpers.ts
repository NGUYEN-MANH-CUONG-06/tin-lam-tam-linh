export type PaymentSummaryEnv = "production" | "sandbox" | "ALL";

export type PaymentChartRange = 7 | 14 | 30;

export type PaymentStatusTone = "paid" | "pending" | "danger" | "muted";

export type PaymentEnvTone = "prod" | "sandbox" | "legacy";

export interface PaymentDailyPoint {
  date: string;
  membershipVnd: number;
  digitalVnd: number;
  totalVnd: number;
  orders: number;
}

export interface PaymentSeriesPointView extends PaymentDailyPoint {
  label: string;
}

export function formatPaymentEnvLabel(
  env: string | null | undefined,
): string {
  const normalized = String(env || "").trim();
  if (normalized === "production") return "Thực tế (Production)";
  if (normalized === "sandbox") return "Thử nghiệm (Sandbox)";
  if (normalized === "ALL") return "Tất cả môi trường";
  if (normalized === "legacy") return "Dữ liệu cũ";
  return normalized || "Không rõ";
}

export function formatPaymentEnvShort(env: string | null | undefined): {
  label: string;
  tone: PaymentEnvTone;
} {
  const normalized = String(env || "").trim().toLowerCase();
  if (normalized === "production") {
    return { label: "Thực tế", tone: "prod" };
  }
  if (normalized === "sandbox") {
    return { label: "Thử nghiệm", tone: "sandbox" };
  }
  return { label: "Dữ liệu cũ", tone: "legacy" };
}

export function formatPaymentProviderLabel(
  provider: string | null | undefined,
): string {
  const raw = String(provider || "").trim();
  if (!raw) return "Hệ thống";
  const upper = raw.toUpperCase();
  const labels: Record<string, string> = {
    SEPAY: "SePay",
    VNPAY: "VNPay",
    MOMO: "MoMo",
    ADMIN_MANUAL: "Admin cấp thủ công",
  };
  return labels[upper] || raw;
}

export function formatDigitalItemKind(kind: string | null | undefined): string {
  const raw = String(kind || "").trim();
  if (!raw) return "Vật phẩm số";
  const upper = raw.toUpperCase();
  const labels: Record<string, string> = {
    CONSUMABLE: "Vật phẩm tiêu hao",
    PERMANENT: "Vật phẩm vĩnh viễn",
    GIFT: "Quà tặng",
  };
  return labels[upper] || raw;
}

export function formatPaymentStatusInfo(status: string | null | undefined): {
  label: string;
  tone: PaymentStatusTone;
} {
  const upper = String(status || "").trim().toUpperCase();
  switch (upper) {
    case "PAID":
      return { label: "Đã thanh toán", tone: "paid" };
    case "PENDING":
      return { label: "Chờ xác nhận", tone: "pending" };
    case "FAILED":
      return { label: "Không thành công", tone: "danger" };
    case "CANCELLED":
      return { label: "Đã hủy", tone: "muted" };
    case "ABANDONED":
      return { label: "Đã bỏ yêu cầu", tone: "muted" };
    case "EXPIRED":
      return { label: "Hết hạn mở thanh toán", tone: "muted" };
    default:
      return { label: String(status || "").trim() || "Không rõ", tone: "muted" };
  }
}

export function formatChartDayVi(isoDate: string): string {
  const trimmed = String(isoDate || "").trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (match) {
    return `${match[3]}/${match[2]}`;
  }
  return trimmed;
}

export function summarizeSeriesSlice(
  series: PaymentDailyPoint[],
  range: PaymentChartRange,
): {
  points: PaymentSeriesPointView[];
  totalVnd: number;
  totalOrders: number;
  maxDailyVnd: number;
} {
  const safeSeries = Array.isArray(series) ? series : [];
  const points = safeSeries.slice(-range).map((point) => ({
    ...point,
    label: formatChartDayVi(point.date),
  }));
  let totalVnd = 0;
  let totalOrders = 0;
  let maxDailyVnd = 0;
  for (const point of points) {
    totalVnd += point.totalVnd;
    totalOrders += point.orders;
    if (point.totalVnd > maxDailyVnd) {
      maxDailyVnd = point.totalVnd;
    }
  }
  return {
    points,
    totalVnd,
    totalOrders,
    maxDailyVnd: Math.max(1, maxDailyVnd),
  };
}

export function formatPaymentResultRange(
  page: number,
  pageSize: number,
  total: number,
  visibleCount: number,
): string {
  if (total <= 0 || visibleCount <= 0) return "0 đơn thanh toán";
  const safePage = Math.max(1, page);
  const safePageSize = Math.max(1, pageSize);
  const start = (safePage - 1) * safePageSize + 1;
  const end = Math.min(total, start + visibleCount - 1);
  return `Hiển thị ${start.toLocaleString("vi-VN")}–${end.toLocaleString("vi-VN")} / ${total.toLocaleString("vi-VN")} đơn`;
}

export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

export interface AdminRevenueSummary {
  environment: "production" | "sandbox" | "ALL";
  days: number;
  byEnvironment: {
    production: { paidRevenueVnd: number; paidOrders: number };
    sandbox: { paidRevenueVnd: number; paidOrders: number };
    legacy: { paidRevenueVnd: number; paidOrders: number };
  };
  totals: {
    paidRevenueVnd: number;
    membershipRevenueVnd: number;
    digitalRevenueVnd: number;
    paidOrderCount: number;
    pendingOrderCount: number;
    expiredOrderCount: number;
    failedOrCancelledCount: number;
    openAlertsCount: number;
    openDigitalReviewsCount: number;
    activeSubscriptionsCount: number;
  };
  config: {
    currentSePayEnv: string;
    membershipSalesEnabled: boolean;
    digitalSalesEnabled: boolean;
  };
}

export function formatVnd(amount: number | null | undefined): string {
  return `${Math.round(Number(amount) || 0).toLocaleString("vi-VN")}đ`;
}

export function formatActivationRate(rate: number | null | undefined): {
  value: string;
  hasSample: boolean;
  note: string;
} {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) {
    return {
      value: "—",
      hasSample: false,
      note: "Chưa có mẫu đăng ký bật đo lường trong 30 ngày (check-in, lưu bài hoặc checklist)",
    };
  }
  return {
    value: `${rate}%`,
    hasSample: true,
    note: "Hoàn thành check-in, lưu bài văn hóa hoặc checklist nghi lễ trong 24 giờ đầu",
  };
}

export function computeTrendMaxValue(
  data: Array<{ value: number; secondary?: number }>,
): number {
  const peak = data.reduce(
    (max, item) => Math.max(max, Number(item.value) || 0, Number(item.secondary) || 0),
    0,
  );
  if (peak <= 0) return 10;
  if (peak <= 5) return 5;
  if (peak <= 10) return 10;
  const magnitude = 10 ** Math.floor(Math.log10(peak));
  const step = peak / magnitude <= 2 ? magnitude / 2 : magnitude;
  return Math.ceil(peak / step) * step;
}

export function formatTrendAxisLabel(point: {
  date?: string;
  label: string;
}): { short: string; full: string } {
  const match = point.date?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (match) {
    const [, yyyy, mm, dd] = match;
    return {
      short: `${point.label} ${dd}/${mm}`,
      full: `${point.label}, ${dd}/${mm}/${yyyy}`,
    };
  }
  return { short: point.label, full: point.label };
}

export function getTooltipAlignClass(
  index: number,
  total: number,
): "is-left" | "is-right" | "is-center" {
  if (total <= 1) return "is-center";
  if (index === 0) return "is-left";
  if (index === total - 1) return "is-right";
  return "is-center";
}

export function sumOverviewPendingReviews(
  content:
    | {
        articlesAwaitingReview?: number;
        calendarEventsAwaitingReview?: number;
        xamLotsAwaitingReview?: number;
        ritualsAwaitingReview?: number;
        prayersAwaitingReview?: number;
      }
    | null
    | undefined,
  signalsPendingCount: number | null = null,
): number {
  if (!content) return signalsPendingCount || 0;
  return (
    (content.articlesAwaitingReview || 0) +
    (content.calendarEventsAwaitingReview || 0) +
    (content.xamLotsAwaitingReview || 0) +
    (content.ritualsAwaitingReview || 0) +
    (content.prayersAwaitingReview || 0) +
    (signalsPendingCount || 0)
  );
}

export function countOpenCommerceAlerts(
  revenue: AdminRevenueSummary | null | undefined,
): number {
  return (
    (revenue?.totals?.openAlertsCount || 0) +
    (revenue?.totals?.openDigitalReviewsCount || 0)
  );
}

export function formatUpdatedClock(value: Date | null): string {
  if (!value || Number.isNaN(value.getTime())) return "";
  return new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(value);
}

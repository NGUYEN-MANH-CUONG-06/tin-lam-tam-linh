import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Package,
  RefreshCw,
  Search,
  ShieldCheck,
  TrendingUp,
  X,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { toast } from "../components/ui/Toast";
import {
  escapeCsvCell,
  formatChartDayVi,
  formatDigitalItemKind,
  formatPaymentEnvLabel,
  formatPaymentEnvShort,
  formatPaymentProviderLabel,
  formatPaymentResultRange,
  formatPaymentStatusInfo,
  summarizeSeriesSlice,
  type PaymentChartRange,
  type PaymentDailyPoint,
  type PaymentSummaryEnv,
} from "./paymentAdminHelpers";

interface PaymentRow {
  id: string;
  amount: number;
  status: string;
  payment_provider: string;
  payment_environment: string;
  transaction_no: string | null;
  created_at: string;
  expires_at: string;
  paid_at: string | null;
  users: { email: string };
  membership_plans?: { code: string; name: string };
  item_code?: string;
  quantity?: number;
  payment_review_status?: "NONE" | "OPEN" | "RESOLVED";
  payment_review_note?: string | null;
}

interface PaymentPage {
  items: PaymentRow[];
  total: number;
  page: number;
  pageSize: number;
}

interface RevenueSummary {
  environment: PaymentSummaryEnv;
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
  digitalCatalog: Array<{
    code: string;
    name: string;
    kind: string;
    price: number | null;
    saleEnabled: boolean;
    paidOrders: number;
    unitsSold: number;
    revenueVnd: number;
  }>;
  dailySeries: PaymentDailyPoint[];
  config: {
    currentSePayEnv: string;
    membershipSalesEnabled: boolean;
    digitalSalesEnabled: boolean;
  };
}

const ENV_OPTIONS: Array<{ value: PaymentSummaryEnv; label: string }> = [
  { value: "production", label: "Thực tế" },
  { value: "sandbox", label: "Thử nghiệm" },
  { value: "ALL", label: "Tất cả" },
];

const CHART_RANGES: PaymentChartRange[] = [7, 14, 30];

const STATUS_FILTER_OPTIONS = [
  { value: "ALL", label: "Tất cả trạng thái" },
  { value: "PENDING", label: "Chờ xác nhận" },
  { value: "PAID", label: "Đã thanh toán" },
  { value: "FAILED", label: "Không thành công" },
  { value: "CANCELLED", label: "Đã hủy" },
  { value: "ABANDONED", label: "Đã bỏ yêu cầu" },
  { value: "EXPIRED", label: "Hết hạn mở thanh toán" },
];

function dateLabel(value: string | null) {
  return value ? new Date(value).toLocaleString("vi-VN") : "—";
}

export function AdminPaymentsPanel() {
  const [kind, setKind] = useState<"membership" | "digital">("membership");
  const [status, setStatus] = useState("ALL");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [ordersReload, setOrdersReload] = useState(0);
  const [summaryReload, setSummaryReload] = useState(0);
  const [data, setData] = useState<PaymentPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});

  // Revenue summary state
  const [summaryEnv, setSummaryEnv] = useState<PaymentSummaryEnv>("production");
  const [chartRange, setChartRange] = useState<PaymentChartRange>(14);
  const [summary, setSummary] = useState<RevenueSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState("");

  const versionRef = useRef(0);
  const summaryVersionRef = useRef(0);
  const lockRef = useRef(false);

  useEffect(() => {
    const version = ++summaryVersionRef.current;
    setSummaryLoading(true);
    setSummaryError("");
    const params = new URLSearchParams({
      environment: summaryEnv,
      days: "30",
    });
    void apiRequest<RevenueSummary>(`/admin/payments/summary?${params}`)
      .then((result) => {
        if (version === summaryVersionRef.current) {
          setSummary(result);
        }
      })
      .catch((cause) => {
        if (version === summaryVersionRef.current) {
          setSummaryError(
            cause instanceof Error
              ? cause.message
              : "Chưa tải được thống kê doanh thu.",
          );
        }
      })
      .finally(() => {
        if (version === summaryVersionRef.current) {
          setSummaryLoading(false);
        }
      });

    return () => {
      summaryVersionRef.current += 1;
    };
  }, [summaryEnv, summaryReload]);

  useEffect(() => {
    const version = ++versionRef.current;
    setLoading(true);
    setError("");
    setData(null);

    const params = new URLSearchParams({
      kind,
      status,
      q: query,
      page: String(page),
    });

    void apiRequest<PaymentPage>(`/admin/payments?${params}`)
      .then((result) => {
        if (version === versionRef.current) {
          setData(result);
        }
      })
      .catch((cause) => {
        if (version === versionRef.current) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Chưa tải được đơn thanh toán.",
          );
        }
      })
      .finally(() => {
        if (version === versionRef.current) {
          setLoading(false);
        }
      });

    return () => {
      versionRef.current += 1;
    };
  }, [kind, status, query, page, ordersReload]);

  const copyText = (value: string, label: string) => {
    if (!value) return;
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard
        .writeText(value)
        .then(() => {
          toast.success(`Đã sao chép ${label}.`, "Đã sao chép");
        })
        .catch(() => {
          toast.error(`Không thể sao chép ${label}.`, "Sao chép thất bại");
        });
    } else {
      toast.info(`${label}: ${value}`, "Sao chép thủ công");
    }
  };

  const resetOrderFilters = () => {
    setStatus("ALL");
    setSearch("");
    setQuery("");
    setPage(1);
    setMessage("");
    setOrdersReload((value) => value + 1);
  };

  const reconcile = async (id: string) => {
    if (lockRef.current) return;

    lockRef.current = true;
    setBusyId(id);
    setError("");
    setMessage("");

    const version = versionRef.current;

    try {
      const result = await apiRequest<{
        status: string;
        reconciliation?: string;
      }>(`/admin/payments/${encodeURIComponent(id)}/reconcile`, {
        method: "POST",
      });

      if (version !== versionRef.current) return;

      const statusInfo = formatPaymentStatusInfo(result.status);
      const feedback =
        result.status === "PAID"
          ? `Đơn ${id}: đã xác nhận thanh toán.`
          : `Đơn ${id}: ${statusInfo.label}. Kết quả đối soát: ${
              result.reconciliation ?? "không thay đổi"
            }.`;
      setMessage(feedback);
      if (result.status === "PAID") {
        toast.success(feedback, "Đối soát thành công");
      } else {
        toast.info(feedback, "Kết quả đối soát");
      }

      setOrdersReload((value) => value + 1);
      setSummaryReload((value) => value + 1);
    } catch (cause) {
      if (version === versionRef.current) {
        const errMsg =
          cause instanceof Error ? cause.message : "Chưa đối soát được đơn.";
        setError(errMsg);
        toast.error(errMsg, "Đối soát chưa hoàn tất");
      }
    } finally {
      lockRef.current = false;
      setBusyId("");
    }
  };

  const resolveReview = async (id: string) => {
    if (lockRef.current) return;

    const note = (resolutionNotes[id] ?? "").trim();

    if (note.length < 20) {
      const msg = "Ghi rõ kết quả xử lý, ít nhất 20 ký tự.";
      setError(msg);
      toast.warning(msg, "Thiếu nội dung xử lý");
      return;
    }

    lockRef.current = true;
    setBusyId(id);
    setError("");
    setMessage("");

    const version = versionRef.current;

    try {
      await apiRequest(`/admin/payments/${encodeURIComponent(id)}/review-resolution`, {
        method: "PATCH",
        body: JSON.stringify({ note }),
      });

      if (version !== versionRef.current) return;

      const feedback = "Đã ghi nhận xử lý cảnh báo.";
      setMessage(feedback);
      toast.success(feedback, "Đã lưu kết quả");
      setOrdersReload((value) => value + 1);
      setSummaryReload((value) => value + 1);
    } catch (cause) {
      if (version === versionRef.current) {
        const errMsg =
          cause instanceof Error
            ? cause.message
            : "Chưa lưu được kết quả xử lý.";
        setError(errMsg);
        toast.error(errMsg, "Không thể lưu kết quả");
      }
    } finally {
      lockRef.current = false;
      setBusyId("");
    }
  };

  const exportCurrentPageCsv = () => {
    if (!data?.items.length) return;
    const headers = [
      "MaDon",
      "Email",
      "SanPham",
      "SoTienVND",
      "TrangThai",
      "Cong",
      "MoiTruong",
      "MaGiaoDich",
      "TaoLuc",
      "ThanhToanLuc",
    ];
    const rows = data.items.map((row) =>
      [
        row.id,
        row.users.email,
        row.membership_plans?.name ?? `${row.item_code ?? ""} x${row.quantity ?? 1}`,
        row.amount,
        row.status,
        row.payment_provider,
        row.payment_environment,
        row.transaction_no ?? "",
        row.created_at,
        row.paid_at ?? "",
      ]
        .map(escapeCsvCell)
        .join(","),
    );
    const csv = `\uFEFF${headers.map(escapeCsvCell).join(",")}\n${rows.join("\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `don-thanh-toan-${kind}-trang-${data.page}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success(
      `Đã xuất ${data.items.length} đơn ở trang ${data.page} sang CSV.`,
      "Xuất CSV thành công",
    );
  };

  const seriesSlice = useMemo(
    () => summarizeSeriesSlice(summary?.dailySeries ?? [], chartRange),
    [summary?.dailySeries, chartRange],
  );

  const disabled = loading || Boolean(busyId);
  const controlClass =
    "min-h-10 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink disabled:opacity-50";
  const hasOrderFilters = status !== "ALL" || Boolean(query);
  const pageCount = data
    ? Math.max(1, Math.ceil(data.total / Math.max(1, data.pageSize)))
    : 1;
  const activeStatusLabel =
    STATUS_FILTER_OPTIONS.find((opt) => opt.value === status)?.label ?? status;

  const summaryEnvShort = formatPaymentEnvShort(summaryEnv);
  const serverEnvShort = formatPaymentEnvShort(summary?.config.currentSePayEnv);
  const totalRevenueMix = summary
    ? Math.max(
        1,
        summary.totals.membershipRevenueVnd + summary.totals.digitalRevenueVnd,
      )
    : 1;
  const membershipSharePct = summary
    ? Math.round((summary.totals.membershipRevenueVnd / totalRevenueMix) * 100)
    : 0;
  const digitalSharePct = summary
    ? Math.round((summary.totals.digitalRevenueVnd / totalRevenueMix) * 100)
    : 0;

  return (
    <div className="admin-payments-panel">
      {/* Revenue & Reconciliation Summary Deck */}
      <section
        className={`admin-payment-section ${summary && summaryLoading ? "is-refreshing" : ""}`}
        aria-label="Tổng quan Doanh thu và Đối soát"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <span className="admin-payment-icon-badge" aria-hidden="true">
              <TrendingUp size={18} />
            </span>
            <div>
              <h2>Tổng quan Doanh thu &amp; Đối soát</h2>
              <p className="mt-1 text-xs text-muted">
                Phân tách rạch ròi doanh thu thực tế và giao dịch thử nghiệm để đối soát chính xác.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className="admin-payment-env-tabs"
              role="tablist"
              aria-label="Môi trường doanh thu"
            >
              {ENV_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  role="tab"
                  aria-selected={summaryEnv === opt.value}
                  className={`admin-payment-env-btn ${summaryEnv === opt.value ? "is-active" : ""}`}
                  onClick={() => setSummaryEnv(opt.value)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              disabled={summaryLoading}
              aria-label="Tải lại thống kê doanh thu"
              title="Tải lại thống kê"
              onClick={() => setSummaryReload((value) => value + 1)}
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-line bg-surface px-3 text-sm text-ink hover:border-amber-600/40 disabled:opacity-50"
            >
              <RefreshCw
                size={14}
                className={summaryLoading ? "animate-spin" : ""}
              />
            </button>
          </div>
        </div>

        {summaryEnv === "sandbox" && (
          <p className="mt-4 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle size={14} className="shrink-0" aria-hidden="true" />
            <span>
              Bạn đang xem số liệu giao dịch thử nghiệm (Sandbox). Đây KHÔNG phải doanh thu thật.
            </span>
          </p>
        )}

        {summaryEnv === "ALL" && (
          <p className="mt-4 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
            <AlertTriangle size={14} className="shrink-0" aria-hidden="true" />
            <span>
              Chế độ tổng hợp đang cộng cả doanh thu thực tế và thử nghiệm. Hãy chọn mục{" "}
              <strong>Thực tế</strong> để đối soát tài chính chính thức.
            </span>
          </p>
        )}

        {summaryError && (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-danger"
          >
            <span>{summaryError}</span>
            <button
              type="button"
              className="admin-inline-link-btn"
              onClick={() => setSummaryReload((value) => value + 1)}
            >
              Thử lại
            </button>
          </div>
        )}

        {!summary && summaryLoading && (
          <div className="mt-4 space-y-4">
            <div className="admin-content-deck admin-payments-kpi-deck">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="admin-deck-stat-card admin-membership-kpi-skeleton"
                  aria-hidden="true"
                >
                  <span className="skeleton-line is-sm" />
                  <span className="skeleton-line is-lg" />
                  <span className="skeleton-line is-bar" />
                  <span className="skeleton-line is-sub" />
                </div>
              ))}
            </div>
            <p role="status" className="text-xs text-muted">
              Đang tổng hợp số liệu doanh thu…
            </p>
          </div>
        )}

        {summary && (
          <div className="mt-4 space-y-4">
            <div className="admin-content-deck admin-payments-kpi-deck">
              <div className="admin-deck-stat-card">
                <span className="deck-eyebrow">DOANH THU ĐÃ XÁC NHẬN</span>
                <div className="deck-main-num">
                  <strong className="admin-payment-kpi-revenue">
                    {summary.totals.paidRevenueVnd.toLocaleString("vi-VN")}đ
                  </strong>
                </div>
                <div className="deck-progress">
                  <div
                    className="deck-progress-bar"
                    style={{
                      width: summary.totals.paidRevenueVnd > 0 ? "100%" : "0%",
                      background: "var(--admin-emerald)",
                    }}
                  />
                </div>
                <span className="deck-sub">
                  {summary.totals.paidOrderCount.toLocaleString("vi-VN")} đơn đã thanh toán
                </span>
              </div>

              <div className="admin-deck-stat-card">
                <span className="deck-eyebrow">CƠ CẤU NGUỒN THU</span>
                <div className="admin-payment-kpi-rows">
                  <div className="admin-payment-kpi-row">
                    <span>Hội viên</span>
                    <strong>
                      {summary.totals.membershipRevenueVnd.toLocaleString("vi-VN")}đ
                    </strong>
                  </div>
                  <div className="admin-payment-kpi-row">
                    <span>Vật phẩm</span>
                    <strong>
                      {summary.totals.digitalRevenueVnd.toLocaleString("vi-VN")}đ
                    </strong>
                  </div>
                </div>
                <div className="deck-progress admin-payment-split-bar">
                  <div
                    className="deck-progress-bar"
                    style={{
                      width: `${summary.totals.paidRevenueVnd > 0 ? membershipSharePct : 0}%`,
                      background: "var(--admin-gold)",
                    }}
                  />
                  <div
                    className="deck-progress-bar"
                    style={{
                      width: `${summary.totals.paidRevenueVnd > 0 ? digitalSharePct : 0}%`,
                      background: "var(--admin-emerald)",
                    }}
                  />
                </div>
                <span className="deck-sub">
                  {formatPaymentEnvLabel(summaryEnv)}
                </span>
              </div>

              <div className="admin-deck-stat-card">
                <span className="deck-eyebrow">
                  TRẠNG THÁI ĐƠN · {summaryEnvShort.label.toUpperCase()}
                </span>
                <div className="admin-payment-kpi-rows">
                  <div className="admin-payment-kpi-row">
                    <span>Chờ xác nhận</span>
                    <strong>
                      {summary.totals.pendingOrderCount.toLocaleString("vi-VN")}
                    </strong>
                  </div>
                  <div className="admin-payment-kpi-row">
                    <span>Hết hạn</span>
                    <strong>
                      {summary.totals.expiredOrderCount.toLocaleString("vi-VN")}
                    </strong>
                  </div>
                  <div className="admin-payment-kpi-row">
                    <span>Hủy / Lỗi</span>
                    <strong>
                      {summary.totals.failedOrCancelledCount.toLocaleString("vi-VN")}
                    </strong>
                  </div>
                </div>
              </div>

              <div className="admin-deck-stat-card">
                <span className="deck-eyebrow">CẢNH BÁO &amp; HỘI VIÊN</span>
                <div className="admin-payment-kpi-rows">
                  <div className="admin-payment-kpi-row">
                    <span>Cảnh báo mở</span>
                    <strong
                      className={
                        summary.totals.openAlertsCount > 0
                          ? "text-rose-600 dark:text-rose-400"
                          : ""
                      }
                    >
                      {summary.totals.openAlertsCount.toLocaleString("vi-VN")}
                    </strong>
                  </div>
                  <div className="admin-payment-kpi-row">
                    <span>Rà soát vật phẩm</span>
                    <strong>
                      {summary.totals.openDigitalReviewsCount.toLocaleString("vi-VN")}
                    </strong>
                  </div>
                  <div className="admin-payment-kpi-row">
                    <span>Hội viên hiệu lực</span>
                    <strong className="admin-payment-kpi-gold">
                      {summary.totals.activeSubscriptionsCount.toLocaleString("vi-VN")}
                    </strong>
                  </div>
                </div>
              </div>
            </div>

            <div className="admin-payment-config-strip">
              <span className="admin-payment-config-pill is-neutral">
                Thực tế:{" "}
                <strong>
                  {summary.byEnvironment.production.paidRevenueVnd.toLocaleString("vi-VN")}đ
                </strong>{" "}
                ({summary.byEnvironment.production.paidOrders} đơn)
              </span>
              <span className="admin-payment-config-pill is-neutral">
                Thử nghiệm:{" "}
                <strong>
                  {summary.byEnvironment.sandbox.paidRevenueVnd.toLocaleString("vi-VN")}đ
                </strong>{" "}
                ({summary.byEnvironment.sandbox.paidOrders} đơn)
              </span>
              <span
                className={`admin-payment-config-pill ${serverEnvShort.tone === "prod" ? "is-prod" : "is-sandbox"}`}
              >
                Chế độ cổng SePay: {serverEnvShort.label}
              </span>
              <span
                className={`admin-payment-config-pill ${summary.config.membershipSalesEnabled ? "is-on" : "is-off"}`}
              >
                Bán hội viên: {summary.config.membershipSalesEnabled ? "Đang bật" : "Đang tắt"}
              </span>
              <span
                className={`admin-payment-config-pill ${summary.config.digitalSalesEnabled ? "is-on" : "is-off"}`}
              >
                Bán vật phẩm: {summary.config.digitalSalesEnabled ? "Đang bật" : "Đang tắt"}
              </span>
            </div>

            {/* Revenue bar chart with 7/14/30-day switcher */}
            <div className="admin-payment-chart-box">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-ink">
                    Doanh thu {chartRange} ngày gần nhất · {summaryEnvShort.label}
                  </p>
                  <p className="mt-0.5 text-xs text-muted">
                    Tổng kỳ:{" "}
                    <strong className="text-ink">
                      {seriesSlice.totalVnd.toLocaleString("vi-VN")}đ
                    </strong>{" "}
                    · {seriesSlice.totalOrders.toLocaleString("vi-VN")} đơn đã thanh toán
                  </p>
                </div>
                <div
                  className="admin-payment-range-tabs"
                  role="tablist"
                  aria-label="Khoảng thời gian biểu đồ"
                >
                  {CHART_RANGES.map((days) => (
                    <button
                      key={days}
                      type="button"
                      role="tab"
                      aria-selected={chartRange === days}
                      className={`admin-payment-range-btn ${chartRange === days ? "is-active" : ""}`}
                      onClick={() => setChartRange(days)}
                    >
                      {days} ngày
                    </button>
                  ))}
                </div>
              </div>

              {seriesSlice.totalVnd === 0 ? (
                <div className="admin-payment-chart-empty">
                  <TrendingUp size={18} aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      Chưa có giao dịch phát sinh doanh thu trong {chartRange} ngày qua
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      Phạm vi đang lọc: {formatPaymentEnvLabel(summaryEnv)}
                      {seriesSlice.points.length > 0
                        ? ` (${seriesSlice.points[0].label} – ${seriesSlice.points[seriesSlice.points.length - 1].label})`
                        : ""}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mt-4 flex h-28 items-end gap-1.5">
                  {seriesSlice.points.map((point, index) => {
                    const heightPct = Math.max(
                      point.totalVnd > 0 ? 10 : 3,
                      Math.round((point.totalVnd / seriesSlice.maxDailyVnd) * 100),
                    );
                    const showLabel =
                      chartRange !== 30 ||
                      index % 3 === 0 ||
                      index === seriesSlice.points.length - 1;
                    return (
                      <div
                        key={point.date}
                        className="flex flex-1 flex-col items-center gap-1"
                        title={`${formatChartDayVi(point.date)}: ${point.totalVnd.toLocaleString("vi-VN")}đ (${point.orders} đơn)`}
                      >
                        <div className="flex h-20 w-full items-end">
                          <div
                            className={`admin-payment-bar ${point.totalVnd > 0 ? "is-filled" : ""}`}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span className="h-3 text-[10px] text-muted">
                          {showLabel ? point.label : ""}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Digital shop items overview */}
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full min-w-[580px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-surface-soft/50 text-muted">
                    <th className="px-3.5 py-2.5">Vật phẩm số</th>
                    <th className="px-3.5 py-2.5">Đơn giá</th>
                    <th className="px-3.5 py-2.5">Mở bán</th>
                    <th className="px-3.5 py-2.5 text-right">Đơn đã thanh toán</th>
                    <th className="px-3.5 py-2.5 text-right">SL bán</th>
                    <th className="px-3.5 py-2.5 text-right">Doanh thu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {summary.digitalCatalog.map((item) => (
                    <tr key={item.code}>
                      <td className="px-3.5 py-2.5">
                        <div className="font-semibold text-ink">{item.name}</div>
                        <div className="mt-0.5 text-[11px] text-muted">
                          {formatDigitalItemKind(item.kind)} ·{" "}
                          <span className="font-mono">{item.code}</span>
                        </div>
                      </td>
                      <td className="px-3.5 py-2.5 font-medium">
                        {item.price !== null
                          ? `${item.price.toLocaleString("vi-VN")}đ`
                          : "Quà gói năm"}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <span
                          className={`admin-payment-catalog-badge ${item.saleEnabled ? "is-on" : "is-off"}`}
                        >
                          {item.saleEnabled ? "Đang mở bán" : "Không bán lẻ"}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        {item.paidOrders.toLocaleString("vi-VN")}
                      </td>
                      <td className="px-3.5 py-2.5 text-right">
                        {item.unitsSold.toLocaleString("vi-VN")}
                      </td>
                      <td className="px-3.5 py-2.5 text-right font-semibold">
                        {item.revenueVnd.toLocaleString("vi-VN")}đ
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Orders table & reconciliation */}
      <section
        className="admin-payment-section"
        aria-label="Danh sách đơn thanh toán"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="admin-payment-icon-badge" aria-hidden="true">
              <CreditCard size={18} />
            </span>
            <div>
              <h2>Đơn thanh toán</h2>
              <p className="mt-1 text-xs text-muted">
                Đối soát trực tiếp với SePay. Giao dịch thử nghiệm không được tính vào doanh thu thực tế.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={disabled || !data?.items.length}
            onClick={exportCurrentPageCsv}
            className={`${controlClass} inline-flex items-center gap-2 font-medium`}
          >
            <Download size={15} /> Xuất CSV trang hiện tại
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div
            className="admin-filter-tabs flex flex-wrap gap-2"
            role="tablist"
            aria-label="Loại đơn thanh toán"
          >
            <button
              type="button"
              role="tab"
              aria-selected={kind === "membership"}
              disabled={disabled}
              className={`admin-filter-tab ${kind === "membership" ? "is-active" : ""}`}
              onClick={() => {
                setKind("membership");
                setPage(1);
                setMessage("");
              }}
            >
              <ShieldCheck size={14} aria-hidden="true" />
              Đơn hội viên
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={kind === "digital"}
              disabled={disabled}
              className={`admin-filter-tab ${kind === "digital" ? "is-active" : ""}`}
              onClick={() => {
                setKind("digital");
                setPage(1);
                setMessage("");
              }}
            >
              <Package size={14} aria-hidden="true" />
              Đơn vật phẩm
            </button>
          </div>

          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (disabled) return;
              setPage(1);
              setQuery(search.trim());
              setOrdersReload((value) => value + 1);
              setMessage("");
            }}
          >
            <select
              aria-label="Trạng thái đơn"
              className={controlClass}
              value={status}
              disabled={disabled}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
                setMessage("");
              }}
            >
              {STATUS_FILTER_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <div className="relative min-w-[230px]">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                aria-label="Tìm mã đơn hoặc email"
                type="search"
                className="w-full pl-9 pr-8"
                placeholder="Mã đơn hoặc email…"
                maxLength={200}
                value={search}
                disabled={disabled}
                onChange={(event) => setSearch(event.target.value)}
              />
              {search && (
                <button
                  type="button"
                  aria-label="Xóa từ khóa tìm kiếm"
                  onClick={() => {
                    setSearch("");
                    setQuery("");
                    setPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <button type="submit" className={controlClass} disabled={disabled}>
              Tìm
            </button>

            <button
              type="button"
              disabled={disabled}
              aria-label="Tải lại danh sách đơn"
              title="Tải lại danh sách"
              onClick={() => {
                setOrdersReload((value) => value + 1);
                setMessage("");
              }}
              className="inline-flex min-h-10 items-center justify-center rounded-lg border border-line bg-surface px-3 text-sm text-ink hover:border-amber-600/40 disabled:opacity-50"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            </button>
          </form>
        </div>

        {!loading && data && (
          <div className="admin-result-context-bar">
            <div className="admin-result-context-meta">
              <span>
                {formatPaymentResultRange(
                  data.page,
                  data.pageSize,
                  data.total,
                  data.items.length,
                )}
              </span>
              <span className="admin-context-pill">
                {kind === "membership" ? "Đơn hội viên" : "Đơn vật phẩm"}
              </span>
              {status !== "ALL" && (
                <span className="admin-context-pill">
                  Trạng thái: {activeStatusLabel}
                </span>
              )}
              {query && (
                <span className="admin-context-pill">
                  Từ khóa: &ldquo;{query}&rdquo;
                </span>
              )}
            </div>
            {hasOrderFilters && (
              <button
                type="button"
                className="admin-inline-link-btn"
                onClick={resetOrderFilters}
              >
                Đặt lại bộ lọc
              </button>
            )}
          </div>
        )}

        {loading && (
          <p
            role="status"
            className="mt-4 flex items-center gap-2 text-sm text-muted"
          >
            <RefreshCw size={15} className="animate-spin" /> Đang tải đơn…
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-danger"
          >
            {error}
          </p>
        )}

        {message && (
          <p
            role="status"
            className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-sm text-emerald-800 dark:text-emerald-200"
          >
            <CheckCircle2 size={15} className="shrink-0" aria-hidden="true" />
            <span>{message}</span>
          </p>
        )}

        {data && (
          <>
            {!data.items.length && (
              <div className="mt-4 rounded-xl border border-dashed border-line p-6 text-center text-sm text-muted">
                Không có đơn phù hợp với bộ lọc hiện tại.
                {hasOrderFilters && (
                  <div className="mt-2">
                    <button
                      type="button"
                      className="admin-inline-link-btn"
                      onClick={resetOrderFilters}
                    >
                      Đặt lại bộ lọc
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="mt-4 space-y-3">
              {data.items.map((row) => {
                const statusInfo = formatPaymentStatusInfo(row.status);
                const envShort = formatPaymentEnvShort(row.payment_environment);
                const providerLabel = formatPaymentProviderLabel(
                  row.payment_provider,
                );
                const noteLen = (resolutionNotes[row.id] ?? "").trim().length;

                return (
                  <article key={row.id} className="admin-payment-order-card">
                    <div className="admin-payment-order-top">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <span className="admin-payment-order-id">{row.id}</span>
                        <button
                          type="button"
                          className="admin-membership-copy-btn"
                          title="Sao chép mã đơn"
                          aria-label={`Sao chép mã đơn ${row.id}`}
                          onClick={() => copyText(row.id, "mã đơn")}
                        >
                          <Copy size={12} />
                        </button>
                        <span
                          className={`admin-payment-status-pill is-${statusInfo.tone}`}
                        >
                          {statusInfo.label}
                        </span>
                        <span
                          className={`admin-payment-env-pill is-${envShort.tone}`}
                        >
                          {envShort.label}
                        </span>
                      </div>

                      <div className="admin-payment-order-amount">
                        {row.amount.toLocaleString("vi-VN")}đ
                      </div>
                    </div>

                    <div className="admin-payment-order-meta">
                      <span>
                        <strong>
                          {row.membership_plans?.name ??
                            `${row.item_code ?? "Vật phẩm"} × ${row.quantity ?? 1}`}
                        </strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Cổng: {providerLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 break-all">
                        {row.users.email}
                        <button
                          type="button"
                          className="admin-membership-copy-btn"
                          title="Sao chép email"
                          aria-label={`Sao chép email ${row.users.email}`}
                          onClick={() => copyText(row.users.email, "email")}
                        >
                          <Copy size={11} />
                        </button>
                      </span>
                      {row.transaction_no && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-mono text-xs">
                            GD: {row.transaction_no}
                            <button
                              type="button"
                              className="admin-membership-copy-btn"
                              title="Sao chép mã giao dịch"
                              aria-label={`Sao chép mã giao dịch ${row.transaction_no}`}
                              onClick={() =>
                                copyText(row.transaction_no ?? "", "mã giao dịch")
                              }
                            >
                              <Copy size={11} />
                            </button>
                          </span>
                        </>
                      )}
                    </div>

                    {row.payment_review_status === "OPEN" && (
                      <div className="mt-3 rounded-xl border border-amber-500/50 bg-amber-500/10 p-3.5">
                        <p className="flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-200">
                          <AlertTriangle size={15} aria-hidden="true" />
                          <span>Cần xử lý thanh toán thừa</span>
                        </p>

                        <p className="mt-2 text-sm">{row.payment_review_note}</p>

                        <label className="mt-3 block text-sm">
                          <span className="flex flex-wrap items-center justify-between gap-2">
                            <span>Kết quả xử lý thực tế</span>
                            <span
                              className={`text-xs ${noteLen >= 20 ? "text-emerald-700 dark:text-emerald-300" : "text-muted"}`}
                            >
                              {noteLen}/20 ký tự tối thiểu
                            </span>
                          </span>
                          <textarea
                            className="mt-2 block w-full rounded-lg border border-line bg-surface p-3 text-ink"
                            value={resolutionNotes[row.id] ?? ""}
                            maxLength={1500}
                            disabled={disabled}
                            placeholder="Ghi rõ biên bản đối chiếu hoặc hoàn tiền ngoài hệ thống…"
                            onChange={(event) =>
                              setResolutionNotes((current) => ({
                                ...current,
                                [row.id]: event.target.value,
                              }))
                            }
                          />
                        </label>

                        <p className="mt-2 text-xs text-muted">
                          Chỉ ghi nhận sau khi đã đối chiếu và xử lý thực tế. Nút này không chuyển tiền hoặc thực hiện hoàn tiền. Không nhập mật khẩu, OTP hoặc thông tin thẻ.
                        </p>

                        <button
                          type="button"
                          className={`${controlClass} mt-3 font-medium`}
                          disabled={disabled}
                          onClick={() => void resolveReview(row.id)}
                        >
                          Ghi nhận đã xử lý
                        </button>
                      </div>
                    )}

                    {row.payment_review_status === "RESOLVED" && (
                      <p className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-200">
                        <CheckCircle2
                          size={14}
                          className="mt-0.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>
                          <strong>Cảnh báo đã được xử lý:</strong>{" "}
                          {row.payment_review_note}
                        </span>
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                      <details className="text-xs text-muted">
                        <summary className="cursor-pointer font-medium text-ink">
                          Chi tiết giao dịch
                        </summary>
                        <div className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
                          <p>Tạo lúc: {dateLabel(row.created_at)}</p>
                          <p>Hạn mở thanh toán: {dateLabel(row.expires_at)}</p>
                          <p>Xác nhận thanh toán: {dateLabel(row.paid_at)}</p>
                          <p className="break-all">
                            Mã giao dịch: {row.transaction_no ?? "—"}
                          </p>
                        </div>
                      </details>

                      {row.payment_provider === "SEPAY" &&
                        ["PENDING", "CANCELLED", "EXPIRED"].includes(
                          row.status,
                        ) && (
                          <button
                            type="button"
                            className={`${controlClass} inline-flex items-center gap-1.5 text-xs font-semibold`}
                            disabled={disabled}
                            onClick={() => void reconcile(row.id)}
                          >
                            <RefreshCw
                              size={13}
                              className={busyId === row.id ? "animate-spin" : ""}
                            />
                            {busyId === row.id
                              ? "Đang đối soát…"
                              : "Đối soát với SePay"}
                          </button>
                        )}
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
              <span className="text-xs text-muted">
                Trang <strong className="text-ink">{data.page}</strong> /{" "}
                <strong className="text-ink">{pageCount}</strong> · Tổng{" "}
                {data.total.toLocaleString("vi-VN")} đơn
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  className={controlClass}
                  disabled={disabled || page <= 1}
                  onClick={() => setPage((value) => value - 1)}
                >
                  Trang trước
                </button>
                <button
                  type="button"
                  className={controlClass}
                  disabled={disabled || page >= pageCount}
                  onClick={() => setPage((value) => value + 1)}
                >
                  Trang sau
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { apiRequest } from "../lib/api";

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
  dailySeries: Array<{
    date: string;
    membershipVnd: number;
    digitalVnd: number;
    totalVnd: number;
    orders: number;
  }>;
  config: {
    currentSePayEnv: string;
    membershipSalesEnabled: boolean;
    digitalSalesEnabled: boolean;
  };
}

const statusLabels: Record<string, string> = {
  PENDING: "Chờ xác nhận",
  PAID: "Đã thanh toán",
  FAILED: "Không thành công",
  CANCELLED: "Đã hủy",
  ABANDONED: "Đã bỏ yêu cầu",
  EXPIRED: "Hết hạn mở thanh toán",
};

function dateLabel(value: string | null) {
  return value ? new Date(value).toLocaleString("vi-VN") : "—";
}

function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

export function AdminPaymentsPanel() {
  const [kind, setKind] = useState("membership");
  const [status, setStatus] = useState("ALL");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [data, setData] = useState<PaymentPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});

  // Revenue summary state
  const [summaryEnv, setSummaryEnv] = useState<"production" | "sandbox" | "ALL">("production");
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
            cause instanceof Error ? cause.message : "Chưa tải được thống kê doanh thu.",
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
  }, [summaryEnv, reload]);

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
            cause instanceof Error ? cause.message : "Chưa tải được đơn thanh toán.",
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
  }, [kind, status, query, page, reload]);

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

      setMessage(
        result.status === "PAID"
          ? `Đơn ${id}: đã xác nhận thanh toán.`
          : `Đơn ${id}: ${statusLabels[result.status] ?? result.status}. Kết quả đối soát: ${
              result.reconciliation ?? "không thay đổi"
            }.`,
      );

      setReload((value) => value + 1);
    } catch (cause) {
      if (version === versionRef.current) {
        setError(cause instanceof Error ? cause.message : "Chưa đối soát được đơn.");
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
      setError("Ghi rõ kết quả xử lý, ít nhất 20 ký tự.");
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

      setMessage("Đã ghi nhận xử lý cảnh báo.");
      setReload((value) => value + 1);
    } catch (cause) {
      if (version === versionRef.current) {
        setError(
          cause instanceof Error ? cause.message : "Chưa lưu được kết quả xử lý.",
        );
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
  };

  const disabled = loading || Boolean(busyId);
  const controlClass =
    "min-h-11 rounded-lg border border-line bg-surface px-3 py-2 text-ink disabled:opacity-50";

  const recent14 = summary?.dailySeries.slice(-14) ?? [];
  const maxDaily = Math.max(1, ...recent14.map((point) => point.totalVnd));

  return (
    <div className="space-y-5 text-ink">
      {/* Revenue & Reconciliation Summary Deck */}
      <section className="rounded-2xl border border-line bg-surface p-4 text-ink">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Tổng quan Doanh thu & Đối soát</h2>
            <p className="mt-1 text-xs text-muted">
              Phân tách rạch ròi doanh thu thật (production) và giao dịch thử nghiệm (sandbox).
            </p>
          </div>
          <select
            aria-label="Môi trường doanh thu"
            className={controlClass}
            value={summaryEnv}
            onChange={(e) => setSummaryEnv(e.target.value as "production" | "sandbox" | "ALL")}
          >
            <option value="production">Doanh thu thật (production)</option>
            <option value="sandbox">Thử nghiệm (sandbox)</option>
            <option value="ALL">Tất cả môi trường</option>
          </select>
        </div>

        {summaryEnv === "sandbox" && (
          <p className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
            Bạn đang xem số liệu giao dịch thử nghiệm (sandbox). Đây KHÔNG phải doanh thu thật.
          </p>
        )}

        {summaryEnv === "ALL" && (
          <p className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
            Chế độ tổng hợp đang cộng cả production và sandbox. Hãy chọn “production” để đối soát tài chính thực tế.
          </p>
        )}

        {summaryError && (
          <p role="alert" className="mt-3 text-sm text-danger">
            {summaryError}
          </p>
        )}

        {summaryLoading && (
          <p role="status" className="mt-3 text-sm text-muted">
            Đang tổng hợp số liệu doanh thu…
          </p>
        )}

        {summary && !summaryLoading && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-line bg-surface-soft/40 p-3.5">
                <span className="text-xs text-muted">Doanh thu đã xác nhận</span>
                <p className="mt-1 text-xl font-bold text-emerald-700 dark:text-emerald-300">
                  {summary.totals.paidRevenueVnd.toLocaleString("vi-VN")}đ
                </p>
                <span className="text-[11px] text-muted">
                  {summary.totals.paidOrderCount} đơn PAID
                </span>
              </div>

              <div className="rounded-xl border border-line bg-surface-soft/40 p-3.5">
                <span className="text-xs text-muted">Cơ cấu nguồn thu</span>
                <p className="mt-1 text-sm font-semibold">
                  Hội viên: {summary.totals.membershipRevenueVnd.toLocaleString("vi-VN")}đ
                </p>
                <p className="text-sm font-semibold">
                  Vật phẩm: {summary.totals.digitalRevenueVnd.toLocaleString("vi-VN")}đ
                </p>
              </div>

              <div className="rounded-xl border border-line bg-surface-soft/40 p-3.5">
                <span className="text-xs text-muted">Trạng thái đơn ({summaryEnv})</span>
                <p className="mt-1 text-xs">
                  Chờ xác nhận: <strong>{summary.totals.pendingOrderCount}</strong>
                </p>
                <p className="text-xs">
                  Hết hạn: <strong>{summary.totals.expiredOrderCount}</strong> · Hủy/Lỗi:{" "}
                  <strong>{summary.totals.failedOrCancelledCount}</strong>
                </p>
              </div>

              <div className="rounded-xl border border-line bg-surface-soft/40 p-3.5">
                <span className="text-xs text-muted">Cảnh báo & Hội viên</span>
                <p className="mt-1 text-xs">
                  Cảnh báo mở:{" "}
                  <strong className={summary.totals.openAlertsCount > 0 ? "text-rose-600 dark:text-rose-400" : ""}>
                    {summary.totals.openAlertsCount}
                  </strong>{" "}
                  · Rà soát vật phẩm: <strong>{summary.totals.openDigitalReviewsCount}</strong>
                </p>
                <p className="text-xs">
                  Hội viên đang hiệu lực:{" "}
                  <strong className="text-amber-700 dark:text-amber-300">
                    {summary.totals.activeSubscriptionsCount}
                  </strong>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 text-[11px] text-muted">
              <span>
                Production thực:{" "}
                <strong className="text-ink">
                  {summary.byEnvironment.production.paidRevenueVnd.toLocaleString("vi-VN")}đ
                </strong>{" "}
                ({summary.byEnvironment.production.paidOrders} đơn)
              </span>
              <span>
                Sandbox thử:{" "}
                <strong className="text-ink">
                  {summary.byEnvironment.sandbox.paidRevenueVnd.toLocaleString("vi-VN")}đ
                </strong>{" "}
                ({summary.byEnvironment.sandbox.paidOrders} đơn)
              </span>
              <span>
                Cấu hình máy chủ:{" "}
                <strong className="text-ink">SEPAY_ENV={summary.config.currentSePayEnv}</strong> · Hội viên:{" "}
                <strong className="text-ink">
                  {summary.config.membershipSalesEnabled ? "Bật" : "Tắt"}
                </strong>{" "}
                · Vật phẩm:{" "}
                <strong className="text-ink">
                  {summary.config.digitalSalesEnabled ? "Bật" : "Tắt"}
                </strong>
              </span>
            </div>

            {/* 14-day revenue bar strip */}
            {recent14.length > 0 && (
              <div className="rounded-xl border border-line p-3">
                <p className="text-xs font-semibold text-ink">
                  Doanh thu 14 ngày gần nhất ({summaryEnv})
                </p>
                <div className="mt-3 flex h-24 items-end gap-1.5">
                  {recent14.map((point) => {
                    const heightPct = Math.max(
                      point.totalVnd > 0 ? 8 : 2,
                      Math.round((point.totalVnd / maxDaily) * 100),
                    );
                    return (
                      <div
                        key={point.date}
                        className="flex flex-1 flex-col items-center gap-1"
                        title={`${point.date}: ${point.totalVnd.toLocaleString("vi-VN")}đ (${point.orders} đơn)`}
                      >
                        <div className="flex h-16 w-full items-end">
                          <div
                            className={`w-full rounded-t ${
                              point.totalVnd > 0
                                ? "bg-amber-600/85 dark:bg-amber-400/85"
                                : "bg-line"
                            }`}
                            style={{ height: `${heightPct}%` }}
                          />
                        </div>
                        <span className="text-[9px] text-muted">{point.date.slice(5)}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Digital shop items overview */}
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full min-w-[540px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-line bg-surface-soft/50 text-muted">
                    <th className="px-3 py-2">Vật phẩm số</th>
                    <th className="px-3 py-2">Đơn giá</th>
                    <th className="px-3 py-2">Mở bán</th>
                    <th className="px-3 py-2 text-right">Đơn PAID</th>
                    <th className="px-3 py-2 text-right">SL bán</th>
                    <th className="px-3 py-2 text-right">Doanh thu</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {summary.digitalCatalog.map((item) => (
                    <tr key={item.code}>
                      <td className="px-3 py-2">
                        <div className="font-semibold text-ink">{item.name}</div>
                        <div className="text-[11px] text-muted">
                          {item.code} · {item.kind}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        {item.price !== null ? `${item.price.toLocaleString("vi-VN")}đ` : "Quà gói năm"}
                      </td>
                      <td className="px-3 py-2">
                        {item.saleEnabled ? "Đang mở bán" : "Không bán lẻ"}
                      </td>
                      <td className="px-3 py-2 text-right">{item.paidOrders}</td>
                      <td className="px-3 py-2 text-right">{item.unitsSold}</td>
                      <td className="px-3 py-2 text-right font-semibold">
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
      <section className="rounded-2xl border border-line bg-surface p-4 text-ink">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Đơn thanh toán</h2>
            <p className="mt-1 text-sm text-muted">
              Đối soát lấy kết quả từ SePay. Đơn sandbox là giao dịch thử, không phải doanh thu thật.
            </p>
          </div>
          <button
            type="button"
            disabled={disabled || !data?.items.length}
            onClick={exportCurrentPageCsv}
            className={`${controlClass} inline-flex items-center gap-2 text-sm font-medium`}
          >
            <Download size={15} /> Xuất CSV trang hiện tại
          </button>
        </div>

        <form
          className="mt-4 flex flex-wrap gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (disabled) return;
            setPage(1);
            setQuery(search.trim());
            setReload((value) => value + 1);
            setMessage("");
          }}
        >
          <select
            aria-label="Loại đơn"
            className={controlClass}
            value={kind}
            disabled={disabled}
            onChange={(event) => {
              setKind(event.target.value);
              setPage(1);
              setMessage("");
            }}
          >
            <option value="membership">Hội viên</option>
            <option value="digital">Vật phẩm</option>
          </select>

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
            <option value="ALL">Tất cả trạng thái</option>
            <option value="PENDING">Chờ xác nhận</option>
            <option value="PAID">Đã thanh toán</option>
            <option value="FAILED">Không thành công</option>
            <option value="CANCELLED">Đã hủy</option>
            <option value="ABANDONED">Đã bỏ yêu cầu</option>
            <option value="EXPIRED">Hết hạn mở thanh toán</option>
          </select>

          <input
            aria-label="Tìm mã đơn hoặc email"
            className={controlClass}
            placeholder="Mã đơn hoặc email"
            maxLength={200}
            value={search}
            disabled={disabled}
            onChange={(event) => setSearch(event.target.value)}
          />

          <button type="submit" className={controlClass} disabled={disabled}>
            Tìm / tải lại
          </button>
        </form>

        {loading && (
          <p role="status" className="mt-4">
            Đang tải đơn…
          </p>
        )}

        {error && (
          <p role="alert" className="mt-4 text-danger">
            {error}
          </p>
        )}

        {message && (
          <p role="status" className="mt-4">
            {message}
          </p>
        )}

        {data && (
          <>
            <p className="mt-4 text-sm">
              {data.total} đơn · Trang {data.page}
            </p>

            {!data.items.length && <p className="mt-3">Không có đơn phù hợp.</p>}

            <div className="mt-4 space-y-3">
              {data.items.map((row) => (
                <article key={row.id} className="rounded-xl border border-line p-4">
                  <p className="break-all font-semibold">{row.id}</p>

                  <p className="mt-1 break-all text-sm">{row.users.email}</p>

                  <p className="mt-2 text-sm">
                    {row.membership_plans?.name ?? `${row.item_code} × ${row.quantity}`}
                    {" · "}
                    {row.amount.toLocaleString("vi-VN")}đ
                  </p>

                  <p className="mt-2 text-sm">
                    {statusLabels[row.status] ?? row.status}
                    {" · "}
                    {row.payment_provider}
                    {" · "}
                    {row.payment_environment}
                  </p>

                  {row.payment_review_status === "OPEN" && (
                    <div className="mt-3 rounded-xl border border-amber-500 p-3">
                      <p className="font-semibold">Cần xử lý thanh toán thừa</p>

                      <p className="mt-2 text-sm">{row.payment_review_note}</p>

                      <label className="mt-3 block text-sm">
                        Kết quả xử lý thực tế
                        <textarea
                          className="mt-2 block w-full rounded-lg border border-line bg-surface p-3 text-ink"
                          value={resolutionNotes[row.id] ?? ""}
                          maxLength={1500}
                          disabled={disabled}
                          onChange={(event) =>
                            setResolutionNotes((current) => ({
                              ...current,
                              [row.id]: event.target.value,
                            }))
                          }
                        />
                      </label>

                      <p className="mt-2 text-xs text-muted">
                        Chỉ ghi nhận sau khi đã đối chiếu và xử lý thực tế. Nút này không chuyển
                        tiền hoặc thực hiện hoàn tiền. Không nhập mật khẩu, OTP hoặc thông tin thẻ.
                      </p>

                      <button
                        type="button"
                        className={`${controlClass} mt-3`}
                        disabled={disabled}
                        onClick={() => void resolveReview(row.id)}
                      >
                        Ghi nhận đã xử lý
                      </button>
                    </div>
                  )}

                  {row.payment_review_status === "RESOLVED" && (
                    <p className="mt-3 text-sm">
                      Cảnh báo đã được xử lý: {row.payment_review_note}
                    </p>
                  )}

                  <details className="mt-3 text-sm">
                    <summary className="cursor-pointer">Chi tiết giao dịch</summary>

                    <div className="mt-2 space-y-1 break-all">
                      <p>Tạo: {dateLabel(row.created_at)}</p>
                      <p>Hạn mở thanh toán: {dateLabel(row.expires_at)}</p>
                      <p>Xác nhận thanh toán: {dateLabel(row.paid_at)}</p>
                      <p>Mã giao dịch: {row.transaction_no ?? "—"}</p>
                    </div>
                  </details>

                  {row.payment_provider === "SEPAY" &&
                    ["PENDING", "CANCELLED", "EXPIRED"].includes(row.status) && (
                      <button
                        type="button"
                        className={`${controlClass} mt-3`}
                        disabled={disabled}
                        onClick={() => void reconcile(row.id)}
                      >
                        {busyId === row.id ? "Đang đối soát…" : "Đối soát với SePay"}
                      </button>
                    )}
                </article>
              ))}
            </div>

            <div className="mt-4 flex gap-3">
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
                disabled={disabled || page * data.pageSize >= data.total}
                onClick={() => setPage((value) => value + 1)}
              >
                Trang sau
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

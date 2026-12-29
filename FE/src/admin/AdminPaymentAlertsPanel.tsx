import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { apiRequest } from "../lib/api";
import { toast } from "../components/ui/Toast";
import {
  ALERT_NOTE_MAX,
  ALERT_NOTE_MIN,
  describePaymentAlertEvent,
  detectAlertOrderKind,
  formatAlertEnvironment,
  formatAlertResultRange,
  matchesAlertQuickFilter,
  validateAlertResolutionNote,
  type PaymentAlertStatus,
} from "./paymentAlertHelpers";

interface PaymentAlert {
  id: string;
  order_id: string;
  environment: string;
  event_type: string;
  transaction_id: string;
  status: PaymentAlertStatus;
  resolution_note: string | null;
  created_at: string;
  resolved_at: string | null;
}

interface AlertPage {
  items: PaymentAlert[];
  total: number;
  page: number;
  pageSize: number;
}

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString("vi-VN") : "—";
}

export function AdminPaymentAlertsPanel() {
  const [status, setStatus] = useState<PaymentAlertStatus>("OPEN");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [quickFilter, setQuickFilter] = useState("");
  const [data, setData] = useState<AlertPage | null>(null);
  const [loadedStatus, setLoadedStatus] = useState<PaymentAlertStatus | null>(
    null,
  );
  const [statusCounts, setStatusCounts] = useState<{
    OPEN: number | null;
    RESOLVED: number | null;
  }>({ OPEN: null, RESOLVED: null });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const versionRef = useRef(0);
  const lockRef = useRef(false);

  useEffect(() => {
    const version = ++versionRef.current;
    const otherStatus: PaymentAlertStatus =
      status === "OPEN" ? "RESOLVED" : "OPEN";

    setLoading(true);
    setError("");

    const activeParams = new URLSearchParams({
      status,
      page: String(page),
    });
    const otherParams = new URLSearchParams({
      status: otherStatus,
      page: "1",
    });

    void Promise.allSettled([
      apiRequest<AlertPage>(`/admin/payments/alerts?${activeParams.toString()}`),
      apiRequest<AlertPage>(`/admin/payments/alerts?${otherParams.toString()}`),
    ])
      .then(([activeRes, otherRes]) => {
        if (version !== versionRef.current) return;

        if (activeRes.status === "fulfilled") {
          setData(activeRes.value);
          setLoadedStatus(status);
          setStatusCounts((prev) => ({
            ...prev,
            [status]: activeRes.value.total,
            ...(otherRes.status === "fulfilled"
              ? { [otherStatus]: otherRes.value.total }
              : {}),
          }));
        } else {
          const cause = activeRes.reason;
          setError(
            cause instanceof Error
              ? cause.message
              : "Không tải được cảnh báo thanh toán.",
          );
          if (otherRes.status === "fulfilled") {
            setStatusCounts((prev) => ({
              ...prev,
              [otherStatus]: otherRes.value.total,
            }));
          }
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
  }, [status, page, reload]);

  const switchTab = (nextStatus: PaymentAlertStatus) => {
    if (nextStatus === status) return;
    setStatus(nextStatus);
    setPage(1);
    setQuickFilter("");
    setMessage("");
  };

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

  async function resolveAlert(alert: PaymentAlert) {
    if (lockRef.current || loading || alert.status !== "OPEN") {
      return;
    }

    const noteState = validateAlertResolutionNote(notes[alert.id] ?? "");
    const note = (notes[alert.id] ?? "").trim();

    if (!noteState.valid) {
      const errMsg = `Ghi kết quả xử lý từ ${ALERT_NOTE_MIN} đến ${ALERT_NOTE_MAX.toLocaleString("vi-VN")} ký tự.`;
      setError(errMsg);
      toast.warning(errMsg, "Biên bản chưa hợp lệ");
      return;
    }

    lockRef.current = true;
    setBusyId(alert.id);
    setError("");
    setMessage("");

    const version = versionRef.current;

    try {
      await apiRequest(
        `/admin/payments/alerts/${encodeURIComponent(alert.id)}/resolve`,
        {
          method: "PATCH",
          body: JSON.stringify({ note }),
        },
      );

      if (version !== versionRef.current) return;

      setNotes((current) => {
        const next = { ...current };
        delete next[alert.id];
        return next;
      });

      const okMsg = "Đã lưu kết quả và đóng cảnh báo.";
      setMessage(okMsg);
      toast.success(okMsg, "Đã đóng cảnh báo");
      setReload((current) => current + 1);
    } catch (cause: unknown) {
      if (version === versionRef.current) {
        const errMsg =
          cause instanceof Error
            ? cause.message
            : "Không lưu được kết quả xử lý.";
        setError(errMsg);
        toast.error(errMsg, "Không thể đóng cảnh báo");
      }
    } finally {
      lockRef.current = false;

      if (version === versionRef.current) {
        setBusyId("");
      }
    }
  }

  const disabled = loading || busyId !== "";
  const isInitialLoading = !data && loading;
  const isSwitchingTab = loading && loadedStatus !== status;
  const isRefreshingSameTab = loading && Boolean(data) && loadedStatus === status;

  const filteredItems = useMemo(() => {
    const items = data?.items ?? [];
    if (!quickFilter.trim()) return items;
    return items.filter((item) => matchesAlertQuickFilter(item, quickFilter));
  }, [data?.items, quickFilter]);

  const totalPages = data
    ? Math.max(1, Math.ceil(data.total / Math.max(1, data.pageSize)))
    : 1;
  const openCount = statusCounts.OPEN;
  const resolvedCount = statusCounts.RESOLVED;
  const hasQuickFilter = Boolean(quickFilter.trim());
  const controlClass =
    "min-h-10 rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink disabled:opacity-50";

  return (
    <div className="admin-payment-alerts-panel">
      {/* 1. 3-card KPI Deck */}
      <div className="admin-content-deck admin-payment-alerts-deck">
        {isInitialLoading ? (
          Array.from({ length: 3 }).map((_, idx) => (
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
          ))
        ) : (
          <>
            <button
              type="button"
              className={`admin-deck-stat-card is-clickable ${status === "OPEN" ? "is-selected" : ""}`}
              onClick={() => switchTab("OPEN")}
              title="Mở danh sách cảnh báo cần xử lý"
            >
              <span className="deck-eyebrow">CẢNH BÁO CẦN XỬ LÝ</span>
              <div className="deck-main-num">
                <strong
                  className={
                    (openCount ?? 0) > 0
                      ? "admin-alert-kpi-danger"
                      : "admin-alert-kpi-safe"
                  }
                >
                  {openCount !== null ? openCount.toLocaleString("vi-VN") : "—"}
                </strong>
                <small>cảnh báo</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width:
                      openCount === null
                        ? "0%"
                        : openCount > 0
                          ? "100%"
                          : "100%",
                    background:
                      (openCount ?? 0) > 0
                        ? "var(--admin-crimson, #c53030)"
                        : "var(--admin-emerald)",
                  }}
                />
              </div>
              <span className="deck-sub">
                {(openCount ?? 0) > 0
                  ? "Cần đối chiếu trên SePay và đóng biên bản"
                  : "Hệ thống đang an toàn, không tồn đọng"}
              </span>
            </button>

            <button
              type="button"
              className={`admin-deck-stat-card is-clickable ${status === "RESOLVED" ? "is-selected" : ""}`}
              onClick={() => switchTab("RESOLVED")}
              title="Mở lịch sử cảnh báo đã xử lý"
            >
              <span className="deck-eyebrow">ĐÃ XỬ LÝ &amp; LƯU VẾT</span>
              <div className="deck-main-num">
                <strong>
                  {resolvedCount !== null
                    ? resolvedCount.toLocaleString("vi-VN")
                    : "—"}
                </strong>
                <small>hồ sơ</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: (resolvedCount ?? 0) > 0 ? "100%" : "0%",
                    background: "var(--admin-gold)",
                  }}
                />
              </div>
              <span className="deck-sub">
                Đã ghi nhận vào Nhật ký quản trị
              </span>
            </button>

            <div className="admin-deck-stat-card">
              <span className="deck-eyebrow">PHẠM VI GIÁM SÁT SEPAY</span>
              <div className="deck-main-num">
                <strong>2</strong>
                <small>kịch bản</small>
              </div>
              <div className="deck-progress">
                <div
                  className="deck-progress-bar"
                  style={{
                    width: "100%",
                    background: "var(--admin-gold)",
                  }}
                />
              </div>
              <span className="deck-sub">
                Giao dịch bị hủy · Thanh toán trùng lặp
              </span>
            </div>
          </>
        )}
      </div>

      {/* 2. Safety Callout */}
      <div className="admin-payment-alerts-callout" role="note">
        <ShieldAlert
          size={18}
          className="admin-payment-alerts-callout-icon"
          aria-hidden="true"
        />
        <p>
          Kiểm tra giao dịch trên SePay và đối chiếu đơn hàng trước khi ghi kết
          quả. Đóng cảnh báo chỉ lưu biên bản xử lý vào Nhật ký quản trị, không
          hoàn tiền hoặc điều chỉnh quyền hội viên, vật phẩm.
        </p>
      </div>

      {/* 3. Alerts List Section */}
      <section
        className={`admin-payment-alerts-section ${isRefreshingSameTab ? "is-refreshing" : ""}`}
        aria-label="Danh sách cảnh báo thanh toán"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="admin-filter-tabs flex flex-wrap gap-2"
            role="tablist"
            aria-label="Lọc trạng thái cảnh báo"
          >
            <button
              type="button"
              role="tab"
              aria-selected={status === "OPEN"}
              disabled={busyId !== ""}
              className={`admin-filter-tab ${status === "OPEN" ? "is-active" : ""}`}
              onClick={() => switchTab("OPEN")}
            >
              <AlertTriangle size={14} aria-hidden="true" />
              <span>
                Cần xử lý{openCount !== null ? ` (${openCount})` : ""}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={status === "RESOLVED"}
              disabled={busyId !== ""}
              className={`admin-filter-tab ${status === "RESOLVED" ? "is-active" : ""}`}
              onClick={() => switchTab("RESOLVED")}
            >
              <CheckCircle2 size={14} aria-hidden="true" />
              <span>
                Đã xử lý{resolvedCount !== null ? ` (${resolvedCount})` : ""}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {data && data.items.length > 0 && (
              <div className="relative min-w-[230px]">
                <Search
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={quickFilter}
                  onChange={(event) => setQuickFilter(event.target.value)}
                  placeholder="Lọc mã đơn, mã GD…"
                  aria-label="Lọc nhanh cảnh báo trên trang"
                  className="w-full pl-9 pr-8"
                />
                {quickFilter && (
                  <button
                    type="button"
                    aria-label="Xóa từ khóa lọc"
                    onClick={() => setQuickFilter("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              disabled={disabled}
              onClick={() => setReload((current) => current + 1)}
              className={`${controlClass} inline-flex items-center gap-1.5 font-semibold hover:border-amber-600/40`}
            >
              <RefreshCw
                size={14}
                className={loading ? "animate-spin" : ""}
                aria-hidden="true"
              />
              Làm mới
            </button>
          </div>
        </div>

        {!isInitialLoading && !isSwitchingTab && data && (
          <div className="admin-result-context-bar">
            <div className="admin-result-context-meta">
              <span>
                {formatAlertResultRange(
                  data.page,
                  data.pageSize,
                  data.total,
                  data.items.length,
                )}
              </span>
              <span className="admin-context-pill">
                {status === "OPEN" ? "Cần xử lý" : "Đã xử lý"}
              </span>
              {hasQuickFilter && (
                <span className="admin-context-pill">
                  Lọc trang: &ldquo;{quickFilter.trim()}&rdquo; (
                  {filteredItems.length} kết quả)
                </span>
              )}
            </div>
            {hasQuickFilter && (
              <button
                type="button"
                className="admin-inline-link-btn"
                onClick={() => setQuickFilter("")}
              >
                Xóa bộ lọc
              </button>
            )}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-danger"
          >
            <span>{error}</span>
            <button
              type="button"
              className="admin-inline-link-btn"
              onClick={() => setReload((current) => current + 1)}
            >
              Thử lại
            </button>
          </div>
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

        {(isInitialLoading || isSwitchingTab) && (
          <div className="mt-4 space-y-3" role="status">
            <p className="flex items-center gap-2 text-sm text-muted">
              <RefreshCw size={15} className="animate-spin" /> Đang tải cảnh báo…
            </p>
          </div>
        )}

        {!isInitialLoading &&
          !isSwitchingTab &&
          data &&
          data.items.length === 0 &&
          (status === "OPEN" ? (
            <div className="admin-payment-alerts-empty is-safe">
              <span
                className="admin-payment-alerts-empty-icon"
                aria-hidden="true"
              >
                <ShieldCheck size={24} />
              </span>
              <h3>Hệ thống thanh toán đang an toàn</h3>
              <p>
                Hiện không có cảnh báo giao dịch bị hủy hoặc thanh toán trùng
                lặp nào cần rà soát.
              </p>
              {(resolvedCount ?? 0) > 0 && (
                <button
                  type="button"
                  className={`${controlClass} mt-3 font-medium`}
                  onClick={() => switchTab("RESOLVED")}
                >
                  Xem {resolvedCount} cảnh báo đã xử lý
                </button>
              )}
            </div>
          ) : (
            <div className="admin-payment-alerts-empty">
              <span
                className="admin-payment-alerts-empty-icon"
                aria-hidden="true"
              >
                <CheckCircle2 size={22} />
              </span>
              <h3>Chưa có cảnh báo nào được xử lý</h3>
              <p>
                Khi bạn đóng một cảnh báo đối soát, biên bản xử lý sẽ được lưu
                trữ tại đây để phục vụ kiểm toán.
              </p>
            </div>
          ))}

        {!isInitialLoading &&
          !isSwitchingTab &&
          data &&
          data.items.length > 0 &&
          filteredItems.length === 0 && (
            <div className="admin-payment-alerts-empty">
              <p>Không tìm thấy cảnh báo khớp từ khóa &ldquo;{quickFilter}&rdquo; trên trang này.</p>
              <button
                type="button"
                className="admin-inline-link-btn mt-2"
                onClick={() => setQuickFilter("")}
              >
                Xóa từ khóa
              </button>
            </div>
          )}

        {!isInitialLoading && !isSwitchingTab && filteredItems.length > 0 && (
          <div className="mt-4 space-y-4">
            {filteredItems.map((alert) => {
              const eventInfo = describePaymentAlertEvent(alert.event_type);
              const orderKind = detectAlertOrderKind(alert.order_id);
              const envInfo = formatAlertEnvironment(alert.environment);
              const note = notes[alert.id] ?? "";
              const noteState = validateAlertResolutionNote(note);

              return (
                <article key={alert.id} className="admin-payment-alert-card">
                  <div className="admin-payment-alert-top">
                    <div className="admin-payment-alert-title">
                      {alert.status === "OPEN" ? (
                        <AlertTriangle
                          size={18}
                          className="shrink-0 text-amber-600 dark:text-amber-300"
                          aria-hidden="true"
                        />
                      ) : (
                        <CheckCircle2
                          size={18}
                          className="shrink-0 text-emerald-700 dark:text-emerald-300"
                          aria-hidden="true"
                        />
                      )}
                      <h3>{eventInfo.title}</h3>
                    </div>

                    <div className="admin-payment-alert-badges">
                      <span
                        className={`admin-payment-alert-badge is-${eventInfo.severity}`}
                      >
                        {eventInfo.badge}
                      </span>
                      <span className="admin-payment-alert-badge is-kind">
                        {orderKind.label}
                      </span>
                      <span
                        className={`admin-payment-env-pill is-${envInfo.tone}`}
                      >
                        {envInfo.label}
                      </span>
                      <span
                        className={`admin-payment-alert-badge ${alert.status === "OPEN" ? "is-open" : "is-resolved"}`}
                      >
                        {alert.status === "OPEN" ? "Cần xử lý" : "Đã xử lý"}
                      </span>
                    </div>
                  </div>

                  <p className="admin-payment-alert-guidance">
                    {eventInfo.guidance}
                  </p>

                  <div className="admin-payment-alert-meta-grid">
                    <div className="admin-payment-alert-meta-item">
                      <span className="meta-label">Mã đơn hàng</span>
                      <div className="meta-value">
                        <span className="font-mono break-all">
                          {alert.order_id}
                        </span>
                        <button
                          type="button"
                          className="admin-membership-copy-btn"
                          title="Sao chép mã đơn hàng"
                          aria-label={`Sao chép mã đơn hàng ${alert.order_id}`}
                          onClick={() => copyText(alert.order_id, "mã đơn hàng")}
                        >
                          <Copy size={12} />
                        </button>
                      </div>
                    </div>

                    <div className="admin-payment-alert-meta-item">
                      <span className="meta-label">Mã giao dịch SePay</span>
                      <div className="meta-value">
                        <span className="font-mono break-all">
                          {alert.transaction_id}
                        </span>
                        <button
                          type="button"
                          className="admin-membership-copy-btn"
                          title="Sao chép mã giao dịch SePay"
                          aria-label={`Sao chép mã giao dịch SePay ${alert.transaction_id}`}
                          onClick={() =>
                            copyText(alert.transaction_id, "mã giao dịch SePay")
                          }
                        >
                          <Copy size={12} />
                        </button>
                      </div>
                    </div>

                    <div className="admin-payment-alert-meta-item">
                      <span className="meta-label">Môi trường</span>
                      <div className="meta-value">{envInfo.fullLabel}</div>
                    </div>

                    <div className="admin-payment-alert-meta-item">
                      <span className="meta-label">
                        Thời điểm nhận cảnh báo
                      </span>
                      <div className="meta-value">
                        {formatDate(alert.created_at)}
                      </div>
                    </div>

                    {alert.status === "RESOLVED" && (
                      <div className="admin-payment-alert-meta-item">
                        <span className="meta-label">Thời điểm đóng</span>
                        <div className="meta-value">
                          {formatDate(alert.resolved_at)}
                        </div>
                      </div>
                    )}
                  </div>

                  {alert.status === "OPEN" ? (
                    <form
                      className="mt-4"
                      onSubmit={(event) => {
                        event.preventDefault();
                        void resolveAlert(alert);
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor={`payment-alert-note-${alert.id}`}
                          className="text-sm font-semibold text-ink"
                        >
                          Kết quả đối chiếu và xử lý
                        </label>
                        <span
                          className={`text-xs font-medium ${
                            noteState.tooLong
                              ? "text-danger"
                              : noteState.valid
                                ? "text-emerald-700 dark:text-emerald-300"
                                : "text-muted"
                          }`}
                        >
                          {noteState.helperText}
                        </span>
                      </div>

                      <textarea
                        id={`payment-alert-note-${alert.id}`}
                        value={note}
                        minLength={ALERT_NOTE_MIN}
                        maxLength={ALERT_NOTE_MAX}
                        required
                        rows={4}
                        disabled={disabled}
                        placeholder="Ghi kết quả đã xác minh, hành động đã thực hiện và mã tham chiếu nếu có. Không nhập thông tin thẻ hoặc khóa bí mật."
                        onChange={(event) => {
                          const value = event.target.value;
                          setNotes((current) => ({
                            ...current,
                            [alert.id]: value,
                          }));
                        }}
                        className="mt-2 block w-full"
                      />

                      <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
                        <button
                          type="submit"
                          disabled={disabled || !noteState.valid}
                          className="admin-payment-alert-submit-btn"
                        >
                          {busyId === alert.id
                            ? "Đang lưu…"
                            : "Lưu kết quả và đóng cảnh báo"}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="admin-payment-alert-resolution">
                      <p className="text-xs font-semibold uppercase tracking-wide">
                        Kết quả xử lý đã lưu
                      </p>
                      <p className="mt-1.5 whitespace-pre-wrap text-sm">
                        {alert.resolution_note || "—"}
                      </p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {!isInitialLoading && !isSwitchingTab && data && data.total > 0 && (
          <nav
            aria-label="Phân trang cảnh báo thanh toán"
            className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4"
          >
            <span className="text-xs text-muted">
              Trang <strong className="text-ink">{page}</strong> /{" "}
              <strong className="text-ink">{totalPages}</strong> · Tổng{" "}
              {data.total.toLocaleString("vi-VN")} cảnh báo
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                className={controlClass}
                disabled={disabled || page <= 1}
                onClick={() => setPage((current) => current - 1)}
              >
                Trang trước
              </button>

              <button
                type="button"
                className={controlClass}
                disabled={disabled || page >= totalPages}
                onClick={() => setPage((current) => current + 1)}
              >
                Trang sau
              </button>
            </div>
          </nav>
        )}
      </section>
    </div>
  );
}

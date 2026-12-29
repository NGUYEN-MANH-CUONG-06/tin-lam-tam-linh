import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../lib/api";
import { getOrderStatusBadgeMeta } from "../data/membershipScreenHelpers";

interface Entry {
  id: string;
  name: string;
  amount: number;
  status: string;
  paymentProvider: string;
  paymentEnvironment: string;
  createdAt: string;
  paidAt: string | null;
  paymentWindowExpired: boolean;
  paymentReviewStatus: string;
}

interface HistoryPage {
  items: Entry[];
  total: number;
  page: number;
  pageSize: number;
}

export function PaymentHistory({
  email,
  onLogin,
}: {
  email?: string;
  onLogin?: () => void;
}) {
  const [kind, setKind] = useState("membership");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<HistoryPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [confirmCloseId, setConfirmCloseId] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);

  const versionRef = useRef(0);
  const lockRef = useRef(false);

  useEffect(() => {
    const version = ++versionRef.current;

    setData(null);
    setError("");
    setConfirmCloseId(null);
    setLoading(Boolean(email));

    if (email) {
      const params = new URLSearchParams({
        kind,
        page: String(page),
      });

      void apiRequest<HistoryPage>(`/payments/orders?${params}`)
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
                : "Chưa tải được lịch sử đơn.",
            );
          }
        })
        .finally(() => {
          if (version === versionRef.current) {
            setLoading(false);
          }
        });
    }

    return () => {
      versionRef.current += 1;
    };
  }, [email, kind, page, reload]);

  const reconcile = async (id: string) => {
    if (!email || lockRef.current || loading) return;

    const version = versionRef.current;
    lockRef.current = true;
    setBusyId(id);
    setMessage("");
    setError("");

    try {
      const result = await apiRequest<{
        status: string;
        reconciliation?: string;
        payment_review_status?: string;
      }>(`/payments/sepay/orders/${encodeURIComponent(id)}/reconcile`, {
        method: "POST",
      });

      if (version !== versionRef.current) return;

      const statusMeta = getOrderStatusBadgeMeta(result.status);
      const detail =
        result.payment_review_status === "OPEN"
          ? " Khoản thanh toán cần nhóm hỗ trợ xử lý."
          : result.reconciliation === "NOT_FOUND_ON_PROVIDER"
            ? " Chưa tìm thấy đơn trên SePay."
            : "";

      setMessage(`Đơn ${id}: ${statusMeta.label}.${detail}`);

      if (["PAID", "CANCELLED", "EXPIRED"].includes(result.status)) {
        window.dispatchEvent(new CustomEvent("tltl:commerce-updated"));
      }
      setReload((value) => value + 1);
    } catch (cause) {
      if (version === versionRef.current) {
        setError(
          cause instanceof Error ? cause.message : "Chưa đối soát được đơn.",
        );
      }
    } finally {
      lockRef.current = false;
      setBusyId("");
    }
  };

  const closePendingOrder = async (id: string) => {
    if (!email || lockRef.current || loading) return;

    const version = versionRef.current;
    lockRef.current = true;
    setBusyId(id);
    setMessage("");
    setError("");

    try {
      const result = await apiRequest<{
        id: string;
        status: string;
        alreadyPaid?: boolean;
        unchanged?: boolean;
      }>(`/payments/orders/${encodeURIComponent(id)}/cancel`, {
        method: "POST",
      });

      if (version !== versionRef.current) return;

      const statusMeta = getOrderStatusBadgeMeta(result.status);
      setMessage(
        result.alreadyPaid
          ? `Đơn ${id} đã được xác nhận thanh toán trước đó.`
          : result.unchanged
            ? `Đơn ${id} hiện đang ở trạng thái ${statusMeta.label}.`
            : `Đơn ${id}: đã đóng phiên chờ (${statusMeta.label}).`,
      );
      setConfirmCloseId(null);
      window.dispatchEvent(new CustomEvent("tltl:commerce-updated"));
      setReload((value) => value + 1);
    } catch (cause) {
      if (version === versionRef.current) {
        setError(
          cause instanceof Error
            ? cause.message
            : "Chưa đóng được phiên chờ thanh toán.",
        );
      }
    } finally {
      lockRef.current = false;
      setBusyId("");
    }
  };

  const disabled = loading || Boolean(busyId);
  const buttonClass =
    "min-h-10 rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink hover:border-accent hover:text-accent transition-colors disabled:opacity-50 cursor-pointer";

  return (
    <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-xl font-bold text-ink">
          Lịch sử đơn thanh toán
        </h2>

        {email && (
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="text-xs font-semibold text-muted flex items-center gap-2">
              <span>Loại đơn</span>
              <select
                value={kind}
                disabled={disabled}
                onChange={(event) => {
                  setKind(event.target.value);
                  setPage(1);
                  setMessage("");
                }}
                className="min-h-9 rounded-xl border border-line bg-surface-soft px-3 py-1.5 text-xs font-semibold text-ink"
              >
                <option value="membership">Hội viên</option>
                <option value="digital">Vật phẩm</option>
              </select>
            </label>

            <button
              type="button"
              className="rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:border-accent hover:text-accent transition-colors disabled:opacity-50 cursor-pointer !min-h-0 h-9"
              disabled={disabled}
              onClick={() => setReload((value) => value + 1)}
            >
              Tải lại lịch sử
            </button>
          </div>
        )}
      </div>

      {!email ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/20 bg-accent-soft/50 px-4 py-3">
          <p className="text-sm text-ink">
            Đăng nhập để xem lịch sử đơn thanh toán và đối soát giao dịch của
            tài khoản.
          </p>
          {onLogin && (
            <button
              type="button"
              onClick={onLogin}
              className="min-h-10 rounded-xl bg-action px-4 py-2 text-xs font-semibold text-on-action hover:bg-action-hover transition-colors cursor-pointer"
            >
              Đăng nhập để xem lịch sử đơn
            </button>
          )}
        </div>
      ) : (
        <>
          {loading && (
            <div
              role="status"
              aria-label="Đang tải lịch sử đơn"
              className="space-y-3 animate-pulse"
            >
              <div className="h-24 rounded-2xl bg-surface-soft/75" />
              <div className="h-24 rounded-2xl bg-surface-soft/60" />
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
            >
              {error}
            </p>
          )}

          {message && (
            <p
              role="status"
              className="rounded-xl border border-line bg-surface-soft/60 px-3.5 py-2.5 text-sm text-ink"
            >
              {message}
            </p>
          )}

          {data && (
            <>
              <p className="text-xs font-medium text-muted">
                {data.total} đơn · Trang {data.page}
              </p>

              {!data.items.length && (
                <div className="rounded-2xl border border-dashed border-line bg-surface-soft/40 p-5 text-center text-sm text-muted">
                  Chưa có đơn trong nhóm này.
                </div>
              )}

              <ul className="space-y-3">
                {data.items.map((entry) => {
                  const statusMeta = getOrderStatusBadgeMeta(entry.status);
                  const isConfirming = confirmCloseId === entry.id;
                  return (
                    <li
                      key={entry.id}
                      className="rounded-2xl border border-line bg-surface-soft/40 p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-display font-bold text-ink">
                            {entry.name}
                          </h3>
                          <p className="mt-0.5 break-all text-xs text-muted">
                            Mã đơn: {entry.id}
                          </p>
                        </div>
                        <span
                          className={`membership-badge membership-badge--${statusMeta.tone}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                        <strong className="text-accent tabular-nums">
                          {entry.amount.toLocaleString("vi-VN")}đ
                        </strong>
                        <span className="text-xs text-muted tabular-nums">
                          Tạo lúc{" "}
                          {new Date(entry.createdAt).toLocaleString("vi-VN")}
                        </span>
                      </div>

                      {entry.paymentEnvironment === "sandbox" && (
                        <p className="membership-sandbox-banner text-xs">
                          Đơn thử nghiệm, không phải thanh toán thật.
                        </p>
                      )}

                      {entry.paymentReviewStatus === "OPEN" && (
                        <p className="rounded-xl border border-danger/30 bg-danger-soft px-3 py-2 text-xs text-danger">
                          Khoản thanh toán cần được hỗ trợ. Hãy cung cấp mã đơn
                          khi liên hệ.
                        </p>
                      )}

                      {entry.paymentProvider === "SEPAY" &&
                        ["PENDING", "CANCELLED", "EXPIRED"].includes(
                          entry.status,
                        ) && (
                          <div className="space-y-2.5 pt-1">
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                disabled={disabled}
                                className={buttonClass}
                                onClick={() => void reconcile(entry.id)}
                              >
                                {busyId === entry.id
                                  ? "Đang kiểm tra…"
                                  : "Kiểm tra với SePay"}
                              </button>

                              {entry.status === "PENDING" && !isConfirming && (
                                <button
                                  type="button"
                                  disabled={disabled}
                                  className="min-h-10 rounded-xl border border-danger/35 bg-danger-soft/50 px-4 py-2 text-xs font-semibold text-danger hover:bg-danger-soft transition-colors disabled:opacity-50 cursor-pointer"
                                  onClick={() => setConfirmCloseId(entry.id)}
                                >
                                  Đóng phiên chờ
                                </button>
                              )}
                            </div>

                            {entry.status === "PENDING" && isConfirming && (
                              <div
                                role="alertdialog"
                                aria-label="Xác nhận đóng phiên chờ thanh toán"
                                className="rounded-xl border border-danger/30 bg-danger-soft p-3 text-xs space-y-2"
                              >
                                <p className="font-medium text-danger leading-relaxed">
                                  Đóng phiên chờ thanh toán cho đơn này? Nếu bạn
                                  đã chuyển khoản trước đó, hãy bấm “Kiểm tra
                                  với SePay” để hệ thống xác nhận lại.
                                </p>
                                <div className="flex items-center justify-end gap-2">
                                  <button
                                    type="button"
                                    disabled={disabled}
                                    onClick={() => setConfirmCloseId(null)}
                                    className="rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-semibold text-ink hover:bg-surface-soft cursor-pointer !min-h-0"
                                  >
                                    Hủy
                                  </button>
                                  <button
                                    type="button"
                                    disabled={disabled}
                                    onClick={() =>
                                      void closePendingOrder(entry.id)
                                    }
                                    className="rounded-lg bg-danger-action hover:bg-danger-action-hover px-2.5 py-1 text-xs font-semibold text-on-action cursor-pointer !min-h-0"
                                  >
                                    {busyId === entry.id
                                      ? "Đang đóng…"
                                      : "Xác nhận đóng phiên"}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                    </li>
                  );
                })}
              </ul>

              {(page > 1 || page * data.pageSize < data.total) && (
                <div className="flex gap-3">
                  <button
                    type="button"
                    className={buttonClass}
                    disabled={disabled || page <= 1}
                    onClick={() => setPage((value) => value - 1)}
                  >
                    Trang trước
                  </button>

                  <button
                    type="button"
                    className={buttonClass}
                    disabled={disabled || page * data.pageSize >= data.total}
                    onClick={() => setPage((value) => value + 1)}
                  >
                    Trang sau
                  </button>
                </div>
              )}

              <div className="rounded-2xl border border-line bg-surface-soft/50 p-4 text-xs leading-relaxed text-muted">
                <p className="font-semibold text-ink">
                  Hỗ trợ thanh toán &amp; Chính sách đối soát / hoàn tiền
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4">
                  <li>
                    Sau khi đơn được xác nhận, bấm kiểm tra lại trạng thái hội
                    viên hoặc tải lại kho vật phẩm ở các mục tương ứng.
                  </li>
                  <li>
                    Nếu đã chuyển khoản nhưng đơn chưa cập nhật, chờ 2–3 phút
                    rồi bấm “Kiểm tra với SePay”.
                  </li>
                  <li>
                    Nếu phát sinh thanh toán trùng hoặc cần hỗ trợ hoàn tiền,
                    vui lòng liên hệ nhóm hỗ trợ kèm mã đơn và thời điểm giao
                    dịch.
                  </li>
                  <li>
                    Tuyệt đối không chia sẻ mật khẩu hoặc mã OTP ngân hàng cho
                    bất kỳ ai.
                  </li>
                </ul>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}

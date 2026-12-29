import { useEffect, useRef, useState } from "react";
import { ApiError, apiRequest } from "../lib/api";
import {
  clearMembershipIntent,
  readMembershipIntent,
  type MembershipTerm,
} from "../data/membershipIntent";
import {
  submitSePayCheckout,
  type SePayCheckoutResponse,
} from "../lib/sepayCheckout";

interface MembershipAttempt {
  requestId: string;
  term: "monthly" | "yearly";
}

function readMembershipAttempt(
  key: string | null,
): MembershipAttempt | null {
  if (!key) return null;

  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;

    const value = JSON.parse(raw);

    if (
      typeof value?.requestId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        value.requestId,
      ) ||
      !["monthly", "yearly"].includes(value.term)
    ) {
      sessionStorage.removeItem(key);
      return null;
    }

    return value;
  } catch {
    try {
      sessionStorage.removeItem(key);
    } catch {
      // ignore storage errors
    }
    return null;
  }
}

export interface Status {
  price: number;
  plans: Array<{
    term: "monthly" | "yearly";
    name: string;
    price: number;
    originalPrice?: number;
    months: number;
  }>;
  currency: string;
  paymentEnvironment: "sandbox" | "production";
  aiLimits: {
    successfulReadingsPer24Hours: number;
    providerAttemptsPer24Hours: number;
  };
  salesEnabled: boolean;
  checkoutAvailable: boolean;
  subscription: {
    id: string;
    expires_at: string;
  } | null;
  benefits: Array<{
    name: string;
    free: string;
    premium: string;
    availability: string;
  }>;
  aiUsage: {
    windowHours: number;
    successfulLimit: number;
    providerAttemptLimit: number;
    successfulUsed: number;
    inProgress: number;
    successfulRemaining: number;
    attemptsUsed: number;
    attemptsRemaining: number;
    nextUsableAt: string | null;
  };
}

interface MembershipCheckoutProps {
  email?: string;
  onLogin: (term: MembershipTerm) => void;
  onStatusChange?: (status: Status | null) => void;
  onOpenHistory?: () => void;
}

export function MembershipCheckout({
  email,
  onLogin,
  onStatusChange,
  onOpenHistory,
}: MembershipCheckoutProps) {
  const [status, setStatus] = useState<Status | null>(null);
  const [term, setTerm] = useState<MembershipTerm>("monthly");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pendingOrder, setPendingOrder] = useState(false);
  const [paymentWindowExpired, setPaymentWindowExpired] = useState(false);
  const [acceptNewOrder, setAcceptNewOrder] = useState(false);
  const [displayOrderId, setDisplayOrderId] = useState("");
  const [canResumeOrder, setCanResumeOrder] = useState(false);

  const orderBlocksCheckout =
    pendingOrder && !(paymentWindowExpired && acceptNewOrder);

  const requestVersion = useRef(0);
  const checkoutLock = useRef(false);

  const attemptStorageKey = email
    ? `tltl-membership-attempt:${email.trim().toLowerCase()}`
    : null;

  const refresh = async () => {
    const version = ++requestVersion.current;

    setLoading(true);
    setError("");
    setMessage("");
    setAcceptNewOrder(false);
    setPaymentWindowExpired(false);
    setCanResumeOrder(false);

    try {
      let nextStatus = await apiRequest<Status>("/membership/status");

      const params = new URLSearchParams(window.location.search);
      const returnedOrderId =
        params.get("orderId") ?? params.get("vnp_TxnRef");
      const savedAttempt = readMembershipAttempt(attemptStorageKey);

      if (version === requestVersion.current && savedAttempt) {
        setTerm(savedAttempt.term);
      }

      const savedOrderId = savedAttempt
        ? savedAttempt.requestId.replace(/-/g, "").toLowerCase()
        : null;

      const validReturnedOrderId =
        returnedOrderId && /^[a-f0-9]{32}$/i.test(returnedOrderId)
          ? returnedOrderId
          : null;

      const orderId = savedOrderId ?? validReturnedOrderId;

      if (version === requestVersion.current) {
        setDisplayOrderId(email ? (orderId ?? "") : "");
      }

      let nextMessage = "";
      let waitingForOrder = false;
      let windowExpired = false;

      if (email && orderId) {
        let order: {
          status: string;
          paymentWindowExpired: boolean;
          reconciliation?:
            | "NOT_FOUND_ON_PROVIDER"
            | "PROVIDER_CANCELLED"
            | "AWAITING_PAYMENT"
            | "CONFIRMED";
        };

        try {
          order = await apiRequest(
            `/payments/sepay/orders/${encodeURIComponent(orderId)}/reconcile`,
            {
              method: "POST",
            },
          );
        } catch (err) {
          if (
            err instanceof ApiError &&
            err.status === 404 &&
            savedOrderId !== null &&
            savedOrderId === orderId
          ) {
            // BE chưa tạo được đơn: lần thử tiếp vẫn dùng cùng UUID.
            order = {
              status: "NOT_CREATED",
              paymentWindowExpired: false,
            };
          } else {
            throw err;
          }
        }

        if (version !== requestVersion.current) return;

        if (
          attemptStorageKey &&
          savedOrderId === orderId &&
          ["PAID", "FAILED", "CANCELLED", "EXPIRED", "ABANDONED"].includes(
            order.status,
          )
        ) {
          sessionStorage.removeItem(attemptStorageKey);
        }

        if (order.status === "PAID") {
          nextMessage = "Thanh toán đã được xác nhận.";
          nextStatus = await apiRequest<Status>("/membership/status");
        } else if (order.status === "CANCELLED") {
          nextMessage =
            "SePay đã xác nhận đơn bị hủy. Đơn này chưa cấp hội viên. " +
            "Bạn có thể tạo đơn khác. Nếu đã bị trừ tiền, hãy giữ mã đơn để đối soát.";
        } else if (order.status === "FAILED") {
          nextMessage =
            "Thanh toán chưa thành công. Bạn chưa được cấp hội viên từ giao dịch này.";
        } else if (order.status === "PENDING") {
          waitingForOrder = true;
          windowExpired = order.paymentWindowExpired;

          if (order.reconciliation === "PROVIDER_CANCELLED") {
            nextMessage =
              "SePay báo đơn đã hủy. Đơn này chưa cấp hội viên. " +
              "Nếu đã bị trừ tiền, hãy giữ mã đơn và liên hệ hỗ trợ.";

            if (windowExpired) {
              nextMessage +=
                " Bạn có thể xác nhận kiểm tra đơn cũ bên dưới để tạo đơn khác.";
            }
          } else if (order.reconciliation === "NOT_FOUND_ON_PROVIDER") {
            nextMessage =
              "Đơn đã được tạo trên ứng dụng nhưng chưa tìm thấy trên SePay. " +
              "Bạn chưa được cấp hội viên từ đơn này.";
          } else if (order.reconciliation === "AWAITING_PAYMENT") {
            nextMessage = windowExpired
              ? "Đơn đã hết thời hạn mở thanh toán và chưa được xác nhận trả tiền. " +
                "Hãy kiểm tra giao dịch cũ trước khi tạo đơn khác."
              : "Đơn đang chờ thanh toán hoặc xác nhận cuối cùng từ SePay. " +
                "Chưa cấp hội viên từ đơn này.";
          } else {
            nextMessage = windowExpired
              ? "Đơn đã hết thời hạn mở thanh toán nhưng chưa có kết quả cuối cùng. " +
                "Nếu đã bị trừ tiền, hãy tiếp tục kiểm tra trạng thái."
              : "Đang chờ xác nhận thanh toán. Hãy kiểm tra lại trước khi tạo đơn khác.";
          }
        } else if (order.status === "EXPIRED" || order.status === "ABANDONED") {
          waitingForOrder = false;
          windowExpired = false;
          nextMessage =
            "Phiên chờ thanh toán của đơn cũ đã đóng. Bạn có thể chọn gói và tạo đơn mới. Nếu đã bị trừ tiền từ giao dịch cũ, hãy giữ mã đơn để đối soát.";
        } else if (order.status === "NOT_CREATED") {
          nextMessage =
            "Đơn chưa được tạo. Bạn có thể thử lại bằng cùng mã yêu cầu.";
        } else {
          waitingForOrder = true;
          nextMessage =
            "Trạng thái giao dịch chưa được ứng dụng hỗ trợ. Chưa thể tạo đơn mới từ màn hình này.";
        }
      }

      if (version !== requestVersion.current) return;

      const attempt = readMembershipAttempt(attemptStorageKey);

      setCanResumeOrder(
        Boolean(
          waitingForOrder &&
            !windowExpired &&
            attempt &&
            attempt.requestId.replace(/-/g, "").toLowerCase() === orderId,
        ),
      );

      setStatus(nextStatus);
      setTerm((currentTerm) =>
        nextStatus.plans.some((plan) => plan.term === currentTerm)
          ? currentTerm
          : (nextStatus.plans[0]?.term ?? "monthly"),
      );
      onStatusChange?.(nextStatus);
      setPendingOrder(waitingForOrder);
      setPaymentWindowExpired(windowExpired);
      setMessage(nextMessage);
    } catch {
      if (version !== requestVersion.current) return;

      setStatus(null);
      onStatusChange?.(null);
      setError(
        "Chưa kiểm tra được trạng thái hội viên. Bạn hãy kiểm tra kết nối rồi thử lại.",
      );
    } finally {
      if (version === requestVersion.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    const intendedTerm = readMembershipIntent();
    if (intendedTerm) setTerm(intendedTerm);
    clearMembershipIntent();
  }, []);

  useEffect(() => {
    setStatus(null);
    setPendingOrder(false);

    void refresh();

    const onCommerceUpdated = () => {
      void refresh();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        checkoutLock.current = false;
        setBusy(false);
      }
    };
    window.addEventListener("tltl:commerce-updated", onCommerceUpdated);
    window.addEventListener("pageshow", onPageShow);

    return () => {
      requestVersion.current += 1;
      window.removeEventListener("tltl:commerce-updated", onCommerceUpdated);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [email]);

  const checkout = async () => {
    if (
      checkoutLock.current ||
      loading ||
      !status?.checkoutAvailable ||
      !status.plans.some((plan) => plan.term === term) ||
      (orderBlocksCheckout && !canResumeOrder)
    ) {
      return;
    }

    if (!email) {
      onLogin(term);
      return;
    }

    checkoutLock.current = true;
    setBusy(true);
    setError("");

    try {
      const version = requestVersion.current;

      if (!attemptStorageKey) {
        throw new Error("Cần đăng nhập để thanh toán.");
      }

      let attempt = readMembershipAttempt(attemptStorageKey);

      if (
        !attempt ||
        (pendingOrder && paymentWindowExpired && acceptNewOrder)
      ) {
        attempt = {
          requestId: crypto.randomUUID(),
          term,
        };

        // Lưu trước khi gửi để khôi phục được khi request timeout.
        sessionStorage.setItem(attemptStorageKey, JSON.stringify(attempt));
      }

      if (attempt.term !== term) {
        throw new Error(
          "Bạn có yêu cầu tạo đơn cho gói khác. Hãy chọn lại gói cũ và kiểm tra trạng thái trước.",
        );
      }

      const order = await apiRequest<SePayCheckoutResponse>(
        "/membership/checkout",
        {
          method: "POST",
          body: JSON.stringify({
            term: attempt.term,
            requestId: attempt.requestId,
          }),
        },
      );

      const expectedOrderId = attempt.requestId
        .replace(/-/g, "")
        .toLowerCase();

      if (order.orderId !== expectedOrderId) {
        throw new Error("Mã đơn trả về không khớp.");
      }

      if (version !== requestVersion.current) {
        checkoutLock.current = false;
        setBusy(false);
        return;
      }

      try {
        submitSePayCheckout(order);
      } finally {
        checkoutLock.current = false;
        setBusy(false);
      }
    } catch (err) {
      checkoutLock.current = false;
      setBusy(false);

      setError(
        `${
          err instanceof Error ? err.message : "Chưa mở được thanh toán."
        } Hãy bấm “Kiểm tra lại trạng thái” trước khi tiếp tục.`,
      );
    }
  };

  const selectedPlan = status?.plans.find((plan) => plan.term === term);
  const formattedPrice = selectedPlan
    ? new Intl.NumberFormat("vi-VN").format(selectedPlan.price)
    : "";

  return (
    <section
      className="rounded-3xl border border-line bg-surface p-5 shadow-xs sm:p-6 space-y-4"
      aria-labelledby="membership-checkout-title"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2
            id="membership-checkout-title"
            className="font-display text-xl font-bold text-ink sm:text-2xl"
          >
            Gói Hội viên Tâm An
          </h2>
          <p className="mt-1 text-sm text-muted">
            Chọn thời hạn phù hợp. Giá và trạng thái thanh toán được cập nhật từ
            máy chủ.
          </p>
        </div>

        <button
          type="button"
          disabled={loading || busy}
          onClick={() => void refresh()}
          className="rounded-xl border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink hover:border-accent hover:text-accent transition-colors disabled:opacity-50 cursor-pointer !min-h-0 h-9"
        >
          {loading ? "Đang kiểm tra…" : "Kiểm tra lại trạng thái"}
        </button>
      </div>

      {loading && (
        <div
          role="status"
          aria-label="Đang kiểm tra trạng thái hội viên"
          className="space-y-3 animate-pulse"
        >
          <div className="h-12 rounded-xl bg-surface-soft" />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="h-16 rounded-2xl bg-surface-soft/75" />
            <div className="h-16 rounded-2xl bg-surface-soft/75" />
          </div>
        </div>
      )}

      {!loading && status && (
        <>
          {status.paymentEnvironment === "sandbox" && (
            <p role="status" className="membership-sandbox-banner">
              Môi trường thử nghiệm: giao dịch giả lập, không chuyển tiền thật.
              Hội viên và vật phẩm được cấp ở đây chỉ dùng để kiểm tra chức
              năng.
            </p>
          )}

          {status.subscription && (
            <p className="rounded-xl border border-success/25 bg-success-soft px-3.5 py-2.5 text-sm font-medium text-success">
              Hội viên đang hoạt động đến{" "}
              {new Date(status.subscription.expires_at).toLocaleDateString(
                "vi-VN",
              )}
              .
            </p>
          )}

          {!status.checkoutAvailable && (
            <p className="rounded-xl border border-line bg-surface-soft px-3.5 py-2.5 text-sm text-muted">
              {status.salesEnabled
                ? "Đăng ký và gia hạn đang tạm thời không khả dụng."
                : "Gói hội viên chưa mở bán. Bạn vẫn có thể sử dụng các tính năng miễn phí hiện có."}
            </p>
          )}

          {status.plans.length > 0 && (
            <>
              <fieldset
                disabled={
                  busy ||
                  loading ||
                  orderBlocksCheckout ||
                  !status.checkoutAvailable
                }
                className="grid gap-3 sm:grid-cols-2"
              >
                <legend className="mb-2 text-sm font-semibold text-ink col-span-full">
                  Chọn thời hạn
                </legend>

                {status.plans.map((plan) => {
                  const isYearly = plan.term === "yearly";
                  const originalPrice = isYearly
                    ? plan.originalPrice || 588000
                    : undefined;
                  const discountAmount = originalPrice
                    ? originalPrice - plan.price
                    : 0;
                  const isSelected = term === plan.term;

                  return (
                    <label
                      key={plan.term}
                      className={`membership-plan-card ${isSelected ? "membership-plan-card--selected" : ""}`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="radio"
                          name="membership-term"
                          checked={isSelected}
                          onChange={() => setTerm(plan.term)}
                          className="accent-accent h-4 w-4 shrink-0"
                        />
                        <span className="font-semibold text-sm text-ink">
                          {plan.name}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-2 text-right">
                        {originalPrice && (
                          <span className="line-through text-muted text-xs tabular-nums">
                            {new Intl.NumberFormat("vi-VN").format(
                              originalPrice,
                            )}
                            đ
                          </span>
                        )}
                        <span className="font-bold text-accent text-sm sm:text-base tabular-nums">
                          {new Intl.NumberFormat("vi-VN").format(plan.price)}đ
                        </span>
                        {isYearly && discountAmount > 0 && (
                          <span className="membership-badge membership-badge--gold text-[11px]">
                            Tiết kiệm{" "}
                            {new Intl.NumberFormat("vi-VN").format(
                              discountAmount,
                            )}
                            đ
                          </span>
                        )}
                      </div>
                    </label>
                  );
                })}
              </fieldset>

              {(() => {
                const monthlyPlan = status.plans.find(
                  (p) => p.term === "monthly",
                );
                const yearlyPlan = status.plans.find(
                  (p) => p.term === "yearly",
                );
                const baselineYearlyPrice = monthlyPlan
                  ? monthlyPlan.price * 12
                  : 0;
                const savings =
                  term === "yearly" &&
                  yearlyPlan &&
                  baselineYearlyPrice > yearlyPlan.price
                    ? baselineYearlyPrice - yearlyPlan.price
                    : 0;
                return (
                  <div className="rounded-2xl border border-gold/25 bg-surface-soft/55 p-4 text-sm space-y-1.5">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="font-semibold text-ink">Chi phí:</span>
                      {savings > 0 && (
                        <span className="line-through text-muted text-sm tabular-nums">
                          {baselineYearlyPrice.toLocaleString("vi-VN")}đ
                        </span>
                      )}
                      <span className="font-bold text-accent text-base tabular-nums">
                        {formattedPrice}đ/
                        {term === "yearly" ? "1 năm (12 tháng)" : "tháng"}
                      </span>
                      {savings > 0 && (
                        <span className="membership-badge membership-badge--gold text-xs">
                          Tiết kiệm {savings.toLocaleString("vi-VN")}đ
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted leading-relaxed">
                      Gia hạn thủ công, không tự động trừ tiền. Cả hai gói đều
                      có quyền diễn giải AI theo năm và đọc bài trong thư viện
                      hội viên. Gói 1 năm được tặng kèm một lượt đèn hoa đăng
                      trang trí và quyền sở hữu bình sen ngọc.
                    </p>
                  </div>
                );
              })()}

              {status.checkoutAvailable && (
                <div className="space-y-3">
                  <p className="text-xs sm:text-sm text-muted leading-relaxed">
                    Giới hạn AI: tối đa{" "}
                    {status.aiLimits.successfulReadingsPer24Hours} bản diễn giải
                    trong 24 giờ; tối đa{" "}
                    {status.aiLimits.providerAttemptsPer24Hours} lượt gọi dịch
                    vụ trong 24 giờ, gồm cả lượt thất bại. Diễn giải dùng để tự
                    suy ngẫm, không tính lá số hoặc dự báo chắc chắn tương lai.
                  </p>

                  {pendingOrder && paymentWindowExpired && (
                    <label className="flex items-start gap-3 rounded-xl border border-line bg-surface-soft/50 p-4 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={acceptNewOrder}
                        disabled={busy || loading}
                        onChange={(event) =>
                          setAcceptNewOrder(event.target.checked)
                        }
                        className="mt-1 h-4 w-4 shrink-0 accent-accent"
                      />
                      <span className="text-sm leading-relaxed text-muted">
                        Tôi đã kiểm tra giao dịch cũ và muốn tạo đơn khác. Tôi
                        hiểu đơn cũ vẫn có thể được xác nhận muộn; nếu cả hai
                        đơn thanh toán thành công, cả hai sẽ được tính vào thời
                        hạn hội viên.
                      </span>
                    </label>
                  )}

                  <button
                    type="button"
                    disabled={
                      busy || (orderBlocksCheckout && !canResumeOrder)
                    }
                    onClick={() => void checkout()}
                    className="min-h-11 rounded-xl bg-action px-5 py-2.5 text-sm font-semibold text-on-action hover:bg-action-hover disabled:opacity-50 cursor-pointer shadow-sm transition-colors"
                  >
                    {busy
                      ? "Đang mở thanh toán…"
                      : canResumeOrder
                        ? "Mở lại thanh toán đơn hiện tại"
                        : orderBlocksCheckout
                          ? "Đang chờ xác nhận giao dịch"
                          : !email
                            ? "Đăng nhập để tiếp tục"
                            : status.subscription
                              ? "Gia hạn qua SePay"
                              : "Đăng ký qua SePay"}
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}

      {email && displayOrderId && (
        <div className="rounded-xl border border-line bg-surface-soft/50 p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="break-all text-xs font-medium text-ink">
              Mã đơn: {displayOrderId}
            </p>
            {onOpenHistory && (
              <button
                type="button"
                onClick={onOpenHistory}
                className="text-xs font-semibold text-accent hover:underline cursor-pointer !min-h-0"
              >
                Xem lịch sử đơn thanh toán →
              </button>
            )}
          </div>
          <p className="text-xs text-muted">
            Khi cần hỗ trợ, hãy cung cấp mã đơn và thời điểm giao dịch. Không
            cung cấp mật khẩu hoặc mã OTP ngân hàng.
          </p>
        </div>
      )}

      {message && (
        <p
          role="status"
          className="rounded-xl border border-line bg-surface-soft/60 px-3.5 py-2.5 text-sm text-ink"
        >
          {message}
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-sm text-danger"
        >
          {error}
        </p>
      )}
    </section>
  );
}

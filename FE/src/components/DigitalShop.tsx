import { useEffect, useRef, useState } from "react";
import { ApiError, apiRequest } from "../lib/api";
import {
  submitSePayCheckout,
  type SePayCheckoutResponse,
} from "../lib/sepayCheckout";

type ItemCode =
  | "ROYAL_LANTERN"
  | "GOLDEN_LOTUS"
  | "INCENSE_BURNER"
  | "BOILED_CHICKEN"
  | "FRUIT_PLATE"
  | "WATERMELON"
  | "STICKY_RICE";

interface Item {
  code: ItemCode;
  name: string;
  kind: "CONSUMABLE" | "PERMANENT";
  description: string;
  price: number;
  quantity: number;
}

interface Catalog {
  checkoutAvailable: boolean;
  currency: string;
  items: Item[];
}

interface Order {
  id: string;
  status: string;
  item_code: string;
  itemName: string;
  itemKind: string;
  quantity: number;
  amount: number;
  paymentWindowExpired: boolean;
  reconciliation?: string;
  payment_review_status?: "NONE" | "OPEN" | "RESOLVED";
}

interface Attempt {
  requestId: string;
  orderId: string;
  itemCode: ItemCode;
}

const itemCodes: ItemCode[] = [
  "ROYAL_LANTERN",
  "GOLDEN_LOTUS",
  "INCENSE_BURNER",
  "BOILED_CHICKEN",
  "FRUIT_PLATE",
  "WATERMELON",
  "STICKY_RICE",
];

function readAttempt(key: string): Attempt | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;

    const value = JSON.parse(raw);

    if (
      typeof value?.requestId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        value.requestId,
      )
    ) {
      sessionStorage.removeItem(key);
      return null;
    }

    const expectedId =
      "DI" + value.requestId.replace(/-/g, "").toLowerCase().slice(0, 30);

    // Các yêu cầu cũ chỉ hỗ trợ đèn, chưa lưu itemCode.
    const itemCode = value.itemCode ?? "ROYAL_LANTERN";

    if (value.orderId !== expectedId || !itemCodes.includes(itemCode)) {
      sessionStorage.removeItem(key);
      return null;
    }

    return {
      requestId: value.requestId,
      orderId: expectedId,
      itemCode,
    };
  } catch {
    try {
      sessionStorage.removeItem(key);
    } catch {
      // ignore storage errors
    }
    return null;
  }
}

export function DigitalShop({
  email,
  onLogin,
  onOpenHistory,
}: {
  email?: string;
  onLogin?: () => void;
  onOpenHistory?: () => void;
}) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [ownedCodes, setOwnedCodes] = useState<string[]>([]);
  const [selectedCode, setSelectedCode] = useState<ItemCode>("ROYAL_LANTERN");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [acceptNew, setAcceptNew] = useState(false);
  const [canAbandon, setCanAbandon] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [reload, setReload] = useState(0);
  const [commerceSyncTick, setCommerceSyncTick] = useState(0);

  const attemptRef = useRef<Attempt | null>(null);
  const lockRef = useRef(false);
  const versionRef = useRef(0);

  useEffect(() => {
    const onCommerceUpdated = () => setCommerceSyncTick((value) => value + 1);
    window.addEventListener("tltl:commerce-updated", onCommerceUpdated);
    return () =>
      window.removeEventListener("tltl:commerce-updated", onCommerceUpdated);
  }, []);

  const storageKey = email
    ? `tltl-shop-attempt:${email.trim().toLowerCase()}`
    : null;

  useEffect(() => {
    const version = ++versionRef.current;

    setConflict(false);
    setLoading(true);
    setCatalog(null);
    setOrder(null);
    setOwnedCodes([]);
    setAcceptNew(false);
    setCanAbandon(false);
    setMessage("");
    attemptRef.current = null;

    const load = async () => {
      try {
        const nextCatalog = await apiRequest<Catalog>("/shop");

        let nextOrder: Order | null = null;
        let owned: string[] = [];
        let nextMessage = "";
        let allowAbandon = false;
        const saved = storageKey ? readAttempt(storageKey) : null;

        const params = new URLSearchParams(window.location.search);
        const returned = params.get("orderId") ?? params.get("vnp_TxnRef");
        const returnedId =
          returned && /^DI[a-f0-9]{30}$/i.test(returned) ? returned : null;

        if (version !== versionRef.current) return;
        if (saved && returnedId && saved.orderId !== returnedId) {
          setConflict(true);
          setMessage(
            "Mã đơn trên đường dẫn khác đơn trong tab. Hãy kiểm tra cả hai trong Lịch sử đơn thanh toán → Vật phẩm trước khi thanh toán tiếp.",
          );
          return;
        }

        if (email) {
          const inventory = await apiRequest<{
            items: Array<{ code: string; quantity: number }>;
          }>("/inventory");

          owned = inventory.items
            .filter((item) => item.quantity > 0)
            .map((item) => item.code);

          let orderId = saved?.orderId ?? returnedId;
          if (!orderId) {
            if (version !== versionRef.current) return;
            const pending = await apiRequest<{ orderId: string | null }>(
              "/shop/pending",
            );
            if (version !== versionRef.current) return;
            if (
              pending?.orderId !== null &&
              (typeof pending?.orderId !== "string" ||
                !/^DI[a-f0-9]{30}$/i.test(pending.orderId))
            ) {
              throw new Error("Chưa xác định được đơn đang chờ. Hãy kiểm tra lại.");
            }
            orderId = pending.orderId;
            if (orderId) {
              nextMessage =
                "Đã tìm lại đơn gần nhất đang chờ xác nhận của tài khoản. Kiểm tra trạng thái bên trên trước khi mua lại.";
            }
          }
          if (version !== versionRef.current) return;

          if (orderId) {
            try {
              nextOrder = await apiRequest<Order>(
                `/payments/sepay/orders/${encodeURIComponent(orderId)}/reconcile`,
                { method: "POST" },
              );
              if (nextOrder?.id !== orderId) {
                throw new Error("Mã đơn đối soát không khớp.");
              }
            } catch (error) {
              if (
                error instanceof ApiError &&
                error.status === 404 &&
                saved !== null &&
                saved.orderId === orderId
              ) {
                nextMessage =
                  "Đơn chưa được tạo. Bạn có thể thử lại bằng cùng mã yêu cầu.";
                allowAbandon = true;
              } else {
                throw error;
              }
            }

            // Đối soát có thể vừa cấp vật phẩm, nên tải kho lại.
            if (nextOrder?.status === "PAID") {
              const updated = await apiRequest<{
                items: Array<{ code: string; quantity: number }>;
              }>("/inventory");

              owned = updated.items
                .filter((item) => item.quantity > 0)
                .map((item) => item.code);
            }
          }
        }

        if (version !== versionRef.current) return;

        let activeAttempt = saved;

        if (
          storageKey &&
          nextOrder &&
          saved?.orderId === nextOrder.id &&
          ["PAID", "FAILED", "CANCELLED", "ABANDONED", "EXPIRED"].includes(
            nextOrder.status,
          )
        ) {
          sessionStorage.removeItem(storageKey);
          activeAttempt = null;
        }

        attemptRef.current = activeAttempt;

        if (activeAttempt) {
          setSelectedCode(activeAttempt.itemCode);
        }

        setOwnedCodes(owned);
        setOrder(nextOrder);
        setCatalog(nextCatalog);
        setMessage(nextMessage);
        setCanAbandon(allowAbandon);
      } catch (error) {
        if (version !== versionRef.current) return;

        setCatalog(null);
        setMessage(
          error instanceof Error
            ? error.message
            : "Chưa kiểm tra được cửa hàng.",
        );
      } finally {
        if (version === versionRef.current) {
          setLoading(false);
        }
      }
    };

    void load();

    return () => {
      versionRef.current += 1;
    };
  }, [email, storageKey, reload, commerceSyncTick]);

  const selected = catalog?.items.find((item) => item.code === selectedCode);

  const selectedOwned =
    selected?.kind === "PERMANENT" && ownedCodes.includes(selected.code);

  const unresolvedOrder =
    order &&
    !["PAID", "FAILED", "CANCELLED", "ABANDONED", "EXPIRED"].includes(
      order.status,
    );

  // Đơn hết hạn phải được đóng qua BE trước khi tạo đơn khác.
  const mayReplaceExpired = false;

  const resumable =
    order?.status === "PENDING" &&
    !order.paymentWindowExpired &&
    order.reconciliation !== "PROVIDER_CANCELLED" &&
    attemptRef.current?.orderId === order.id;

  const orderBlocksPurchase =
    Boolean(unresolvedOrder) && !mayReplaceExpired && !resumable;

  const buy = async () => {
    if (
      lockRef.current ||
      loading ||
      !email ||
      !storageKey ||
      !catalog?.checkoutAvailable ||
      !selected ||
      selectedOwned ||
      orderBlocksPurchase
    ) {
      return;
    }

    lockRef.current = true;
    setBusy(true);
    setMessage("");

    const version = versionRef.current;

    try {
      let attempt = attemptRef.current;

      if (!attempt || mayReplaceExpired) {
        const requestId = crypto.randomUUID();
        attempt = {
          requestId,
          itemCode: selected.code,
          orderId: "DI" + requestId.replace(/-/g, "").slice(0, 30),
        };

        sessionStorage.setItem(storageKey, JSON.stringify(attempt));
        attemptRef.current = attempt;

        const url = new URL(window.location.href);
        for (const key of [...url.searchParams.keys()]) {
          if (key === "orderId" || key.startsWith("vnp_")) {
            url.searchParams.delete(key);
          }
        }

        window.history.replaceState(
          window.history.state,
          "",
          `${url.pathname}${url.search}${url.hash}`,
        );
      }

      if (attempt.itemCode !== selected.code) {
        throw new Error(
          "Đang có yêu cầu mua vật phẩm khác. Hãy kiểm tra đơn cũ trước.",
        );
      }

      const result = await apiRequest<SePayCheckoutResponse>("/shop/checkout", {
        method: "POST",
        body: JSON.stringify({
          requestId: attempt.requestId,
          itemCode: attempt.itemCode,
        }),
      });

      if (version !== versionRef.current) return;

      if (result.orderId !== attempt.orderId) {
        throw new Error("Mã đơn trả về không khớp.");
      }

      submitSePayCheckout(result);
    } catch (error) {
      if (version === versionRef.current) {
        setMessage(
          `${
            error instanceof Error
              ? error.message
              : "Chưa mở được thanh toán."
          } Bấm “Kiểm tra lại đơn” trước khi tiếp tục.`,
        );
      }
    } finally {
      lockRef.current = false;
      if (version === versionRef.current) {
        setBusy(false);
      }
    }
  };

  const abandon = async () => {
    const attempt = attemptRef.current;
    if (lockRef.current || loading || !canAbandon || !attempt || !storageKey) {
      return;
    }

    lockRef.current = true;
    setBusy(true);
    setMessage("");

    const version = versionRef.current;

    try {
      const result = await apiRequest<{
        orderId: string;
        abandoned: boolean;
      }>("/shop/attempts/abandon", {
        method: "POST",
        body: JSON.stringify({
          requestId: attempt.requestId,
          itemCode: attempt.itemCode,
        }),
      });

      if (version !== versionRef.current) return;

      if (result.orderId !== attempt.orderId || result.abandoned !== true) {
        throw new Error("Chưa xác nhận được việc bỏ yêu cầu.");
      }

      sessionStorage.removeItem(storageKey);
      attemptRef.current = null;
      setCanAbandon(false);

      const url = new URL(window.location.href);
      if (url.searchParams.get("orderId") === attempt.orderId) {
        url.searchParams.delete("orderId");
      }
      if (url.searchParams.get("vnp_TxnRef") === attempt.orderId) {
        for (const key of [...url.searchParams.keys()]) {
          if (key.startsWith("vnp_")) {
            url.searchParams.delete(key);
          }
        }
      }

      window.history.replaceState(
        window.history.state,
        "",
        `${url.pathname}${url.search}${url.hash}`,
      );

      setReload((value) => value + 1);
    } catch (cause) {
      if (version === versionRef.current) {
        setMessage(
          cause instanceof Error
            ? cause.message
            : "Chưa bỏ được yêu cầu. Hãy kiểm tra lại đơn.",
        );
      }
    } finally {
      lockRef.current = false;
      if (version === versionRef.current) {
        setBusy(false);
      }
    }
  };

  const closeExpiredOrder = async () => {
    if (
      lockRef.current ||
      loading ||
      !acceptNew ||
      !order ||
      order.status !== "PENDING" ||
      !order.paymentWindowExpired
    ) {
      return;
    }

    const closingOrderId = order.id;
    const version = versionRef.current;

    lockRef.current = true;
    setBusy(true);
    setMessage("");

    try {
      const result = await apiRequest<Order>(
        `/shop/orders/${encodeURIComponent(closingOrderId)}/close-window`,
        {
          method: "POST",
          body: JSON.stringify({
            acceptLatePayment: true,
          }),
        },
      );

      if (version !== versionRef.current) return;

      if (result.id !== closingOrderId || result.status !== "EXPIRED") {
        throw new Error("Đơn đã thay đổi trạng thái. Hãy kiểm tra lại.");
      }

      if (storageKey && attemptRef.current?.orderId === closingOrderId) {
        sessionStorage.removeItem(storageKey);
        attemptRef.current = null;
      }

      setAcceptNew(false);
      setReload((value) => value + 1);
    } catch (cause) {
      if (version === versionRef.current) {
        setMessage(
          cause instanceof Error
            ? cause.message
            : "Chưa đóng được thời hạn thanh toán.",
        );
      }
    } finally {
      lockRef.current = false;
      if (version === versionRef.current) {
        setBusy(false);
      }
    }
  };

  const orderMessage = !order
    ? ""
    : order.status === "PAID"
      ? order.payment_review_status === "OPEN"
        ? "Thanh toán đã được xác nhận. Đơn cần được nhóm hỗ trợ kiểm tra."
        : "Thanh toán đã được xác nhận. Bạn có thể kiểm tra vật phẩm trong kho."
      : order.status === "EXPIRED"
        ? "Đã đóng thời hạn mở thanh toán trên ứng dụng. Chưa có xác nhận hủy từ SePay. Bạn có thể tạo đơn khác hoặc tiếp tục kiểm tra đơn cũ."
        : order.status === "ABANDONED"
          ? "Yêu cầu đã được bỏ trước khi mở thanh toán. Không cấp vật phẩm."
          : order.status === "CANCELLED"
            ? "SePay đã xác nhận đơn bị hủy. Chưa cấp vật phẩm. Bạn có thể tạo đơn khác."
            : order.status === "FAILED"
              ? "Giao dịch không thành công. Đơn này không cấp vật phẩm."
              : order.reconciliation === "PROVIDER_CANCELLED"
                ? "SePay báo đơn đã hủy. Chưa cấp vật phẩm từ đơn này."
                : order.reconciliation === "NOT_FOUND_ON_PROVIDER"
                  ? "Chưa tìm thấy đơn trên SePay. Chưa cấp vật phẩm."
                  : order.paymentWindowExpired
                    ? "Đơn hết thời hạn mở thanh toán nhưng chưa có kết quả cuối cùng."
                    : "Đang chờ thanh toán hoặc xác nhận từ SePay.";

  const buttonClass =
    "min-h-10 rounded-xl border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink hover:border-accent hover:text-accent transition-colors disabled:opacity-50 cursor-pointer";

  return (
    <section className="rounded-3xl border border-line bg-surface p-5 sm:p-6 shadow-xs space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-ink">
            Vật phẩm trang trí
          </h2>
          <p className="mt-1 text-sm text-muted leading-relaxed">
            Đèn thường vẫn miễn phí. Vật phẩm trả phí chỉ đổi cách trang trí,
            không làm lời nguyện có hiệu lực hơn.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenHistory && (
            <button
              type="button"
              onClick={onOpenHistory}
              className="text-xs font-semibold text-accent hover:underline cursor-pointer !min-h-0 px-1"
            >
              Lịch sử đơn →
            </button>
          )}
          <button
            type="button"
            disabled={loading || busy}
            className="rounded-xl border border-line bg-surface px-3.5 py-2 text-xs font-semibold text-ink hover:border-accent hover:text-accent transition-colors disabled:opacity-50 cursor-pointer !min-h-0 h-9"
            onClick={() => setReload((value) => value + 1)}
          >
            Kiểm tra lại đơn
          </button>
        </div>
      </div>

      {email && !loading && !order && !conflict && (
        <p className="rounded-xl border border-line bg-surface-soft/50 px-3.5 py-2.5 text-xs text-muted">
          Đã đóng tab khi thanh toán? Kiểm tra mục Lịch sử đơn thanh toán → Vật
          phẩm trước khi mua lại.
        </p>
      )}

      {loading && (
        <div
          role="status"
          aria-label="Đang kiểm tra cửa hàng"
          className="grid gap-3 md:grid-cols-2 animate-pulse"
        >
          {Array.from({ length: 4 }, (_, idx) => (
            <div key={idx} className="h-24 rounded-2xl bg-surface-soft/75" />
          ))}
        </div>
      )}

      {!loading && catalog && (
        <div className="grid gap-3 md:grid-cols-2">
          {catalog.items.map((item) => {
            const owned =
              item.kind === "PERMANENT" && ownedCodes.includes(item.code);
            const isSelected = selectedCode === item.code;

            return (
              <label
                key={item.code}
                className={`membership-shop-card ${isSelected ? "membership-shop-card--selected" : ""}`}
              >
                <input
                  type="radio"
                  name="digital-shop-item"
                  checked={isSelected}
                  disabled={
                    busy ||
                    Boolean(attemptRef.current) ||
                    Boolean(unresolvedOrder && !mayReplaceExpired)
                  }
                  onChange={() => setSelectedCode(item.code)}
                  className="mt-1 h-4 w-4 shrink-0 accent-accent"
                />

                <span className="min-w-0 flex-1 space-y-1.5">
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="font-display text-base font-bold text-ink">
                      {item.name}
                    </strong>
                    <span
                      className={`membership-badge ${item.kind === "PERMANENT" ? "membership-badge--gold" : "membership-badge--muted"}`}
                    >
                      {item.kind === "PERMANENT" ? "Vĩnh viễn" : "Theo lượt"}
                    </span>
                  </span>

                  <span className="block text-sm font-bold text-accent tabular-nums">
                    {item.price.toLocaleString("vi-VN")}đ
                    <span className="font-normal text-muted">
                      {item.kind === "CONSUMABLE"
                        ? ` / ${item.quantity} lượt`
                        : " / sở hữu lâu dài, không tự trừ tiền"}
                    </span>
                  </span>

                  <span className="block text-xs text-muted leading-relaxed">
                    {item.description}
                  </span>

                  {owned && (
                    <span className="membership-badge membership-badge--success">
                      Đã sở hữu
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </div>
      )}

      {catalog && !catalog.checkoutAvailable && (
        <p className="rounded-xl border border-line bg-surface-soft px-3.5 py-2.5 text-sm text-muted">
          Cửa hàng chưa mở thanh toán.
        </p>
      )}

      {order && (
        <div className="rounded-2xl border border-line bg-surface-soft/55 p-4 space-y-2">
          <p className="break-all text-xs font-medium text-muted">
            Mã đơn: {order.id}
          </p>
          <p className="text-sm font-semibold text-ink">
            {order.itemName} · {order.amount.toLocaleString("vi-VN")}đ
          </p>
          <p role="status" className="text-sm text-ink">
            {orderMessage}
          </p>

          {order.payment_review_status === "OPEN" && (
            <p
              role="alert"
              className="rounded-xl border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger"
            >
              Đơn đã nhận thanh toán nhưng bạn đã sở hữu vật phẩm này. Không cấp
              thêm bản sao. Hãy giữ mã đơn để nhóm hỗ trợ đối chiếu và xử lý
              khoản thanh toán thừa.
            </p>
          )}

          {order.status === "PENDING" && order.paymentWindowExpired && (
            <div className="space-y-3 pt-2">
              <label className="flex items-start gap-2.5 text-sm text-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptNew}
                  disabled={busy || loading}
                  onChange={(event) => setAcceptNew(event.target.checked)}
                  className="mt-1 h-4 w-4 shrink-0 accent-accent"
                />
                <span>
                  Tôi đã kiểm tra đơn cũ và muốn đóng thời hạn mở thanh toán
                  trên ứng dụng để có thể tạo đơn khác. Tôi hiểu đây không phải
                  xác nhận hủy từ SePay; đơn cũ vẫn có thể được xác nhận trả
                  tiền muộn. Nếu thanh toán thừa cho vật phẩm vĩnh viễn, tôi cần
                  liên hệ hỗ trợ để xử lý.
                </span>
              </label>

              <button
                type="button"
                className={buttonClass}
                disabled={busy || loading || !acceptNew}
                onClick={() => void closeExpiredOrder()}
              >
                Đóng thời hạn mở thanh toán đơn cũ
              </button>
            </div>
          )}
        </div>
      )}

      {!email && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent/20 bg-accent-soft/50 px-4 py-3">
          <p className="text-sm text-ink">
            Đăng nhập để mua và kiểm tra kho vật phẩm của tài khoản.
          </p>
          {onLogin && (
            <button
              type="button"
              onClick={onLogin}
              className="min-h-10 rounded-xl bg-action px-4 py-2 text-xs font-semibold text-on-action hover:bg-action-hover transition-colors cursor-pointer"
            >
              Đăng nhập để mua vật phẩm
            </button>
          )}
        </div>
      )}

      {email && catalog?.checkoutAvailable && (
        <button
          type="button"
          className="min-h-11 rounded-xl bg-action px-5 py-2.5 text-sm font-semibold text-on-action hover:bg-action-hover disabled:opacity-50 cursor-pointer shadow-sm transition-colors"
          disabled={
            busy || loading || !selected || selectedOwned || orderBlocksPurchase
          }
          onClick={() => void buy()}
        >
          {busy
            ? "Đang mở thanh toán…"
            : selectedOwned
              ? "Đã sở hữu vật phẩm"
              : resumable
                ? "Mở lại thanh toán đơn hiện tại"
                : orderBlocksPurchase
                  ? "Cần kiểm tra đơn hiện tại"
                  : "Mua vật phẩm đã chọn"}
        </button>
      )}

      {message && (
        <p
          role="status"
          className="rounded-xl border border-line bg-surface-soft/60 px-3.5 py-2.5 text-sm text-ink"
        >
          {message}
        </p>
      )}

      {conflict && (
        <button
          type="button"
          className={buttonClass}
          onClick={() => {
            const url = new URL(window.location.href);
            url.searchParams.delete("orderId");
            url.searchParams.delete("vnp_TxnRef");
            window.history.replaceState(window.history.state, "", url);
            setReload((value) => value + 1);
          }}
        >
          Kiểm tra đơn đã lưu trong tab
        </button>
      )}

      {canAbandon && (
        <div className="rounded-xl border border-line bg-surface-soft/50 p-4 space-y-2.5">
          <p className="text-sm text-muted">
            Chưa tìm thấy đơn đã tạo. Bạn có thể thử lại cùng yêu cầu hoặc bỏ
            yêu cầu để chọn vật phẩm khác.
          </p>
          <button
            type="button"
            disabled={busy || loading}
            className={buttonClass}
            onClick={() => void abandon()}
          >
            Bỏ yêu cầu chưa tạo đơn
          </button>
        </div>
      )}
    </section>
  );
}

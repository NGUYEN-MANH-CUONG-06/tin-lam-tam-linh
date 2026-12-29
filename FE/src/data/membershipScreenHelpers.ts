export type MembershipTabKey = "membership" | "shop" | "library" | "partners";

const VALID_TABS: readonly MembershipTabKey[] = [
  "membership",
  "shop",
  "library",
  "partners",
];

/**
 * Chọn tab khởi tạo an toàn khi SePay hoặc liên kết sâu chuyển về /membership.
 * Đơn vật phẩm bắt đầu bằng "DI" + 30 ký tự hex; đơn hội viên gồm 32 ký tự hex.
 */
export function resolveInitialMembershipTab(search: string): MembershipTabKey {
  const params = new URLSearchParams(search);
  const returnedOrderId = params.get("orderId") ?? params.get("vnp_TxnRef");

  if (returnedOrderId) {
    if (/^DI[a-f0-9]{30}$/i.test(returnedOrderId)) {
      return "shop";
    }
    if (/^[a-f0-9]{32}$/i.test(returnedOrderId)) {
      return "membership";
    }
  }

  const tabParam = params.get("tab");
  if (tabParam && (VALID_TABS as readonly string[]).includes(tabParam)) {
    return tabParam as MembershipTabKey;
  }

  return "membership";
}

export interface MembershipAvailabilityMeta {
  label: string;
  tone: "success" | "gold" | "muted";
}

export function getMembershipAvailabilityMeta(
  status: {
    salesEnabled: boolean;
    checkoutAvailable: boolean;
    paymentEnvironment: "sandbox" | "production";
  } | null,
): MembershipAvailabilityMeta {
  if (!status) {
    return { label: "Đang kiểm tra trạng thái", tone: "muted" };
  }
  if (!status.salesEnabled) {
    return { label: "Chưa mở đăng ký và gia hạn", tone: "muted" };
  }
  if (!status.checkoutAvailable) {
    return { label: "Thanh toán đang tạm thời không khả dụng", tone: "muted" };
  }
  if (status.paymentEnvironment === "sandbox") {
    return { label: "Đang mở thanh toán thử nghiệm", tone: "gold" };
  }
  return { label: "Đang mở đăng ký và gia hạn", tone: "success" };
}

export interface OrderStatusBadgeMeta {
  label: string;
  tone: "success" | "gold" | "danger" | "muted";
}

export function getOrderStatusBadgeMeta(status: string): OrderStatusBadgeMeta {
  switch (status) {
    case "PAID":
      return { label: "Đã thanh toán", tone: "success" };
    case "PENDING":
      return { label: "Chờ xác nhận", tone: "gold" };
    case "FAILED":
      return { label: "Không thành công", tone: "danger" };
    case "CANCELLED":
      return { label: "SePay xác nhận đã hủy", tone: "danger" };
    case "ABANDONED":
      return { label: "Đã bỏ yêu cầu trước khi mở thanh toán", tone: "muted" };
    case "EXPIRED":
      return { label: "Đã đóng thời hạn mở thanh toán", tone: "muted" };
    default:
      return { label: status, tone: "muted" };
  }
}

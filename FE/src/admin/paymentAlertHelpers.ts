export type PaymentAlertStatus = "OPEN" | "RESOLVED";

export type PaymentAlertSeverity = "high" | "medium";

export type PaymentAlertEnvTone = "prod" | "sandbox" | "legacy";

export type PaymentAlertOrderKind = "digital" | "membership" | "unknown";

export const ALERT_NOTE_MIN = 20;
export const ALERT_NOTE_MAX = 2000;

export function describePaymentAlertEvent(
  eventType: string | null | undefined,
): {
  title: string;
  badge: string;
  severity: PaymentAlertSeverity;
  guidance: string;
} {
  const raw = String(eventType || "").trim();
  if (raw === "TRANSACTION_VOID") {
    return {
      title: "SePay báo giao dịch bị hủy",
      badge: "Giao dịch bị hủy",
      severity: "high",
      guidance:
        "Đối chiếu trạng thái đơn hàng và quyền hội viên/vật phẩm trên SePay trước khi ghi biên bản xử lý.",
    };
  }
  if (raw === "MULTIPLE_APPROVED_PAYMENTS") {
    return {
      title: "Một đơn có nhiều giao dịch thành công",
      badge: "Thanh toán trùng lặp",
      severity: "high",
      guidance:
        "Kiểm tra số tiền thực nhận trên SePay, xác nhận khoản thanh toán thừa và ghi rõ phương án xử lý.",
    };
  }
  return {
    title: raw || "Cảnh báo giao dịch",
    badge: "Cần đối chiếu",
    severity: "medium",
    guidance:
      "Kiểm tra giao dịch trên SePay và đối chiếu với đơn hàng tương ứng trước khi đóng cảnh báo.",
  };
}

export function detectAlertOrderKind(orderId: string | null | undefined): {
  kind: PaymentAlertOrderKind;
  label: string;
} {
  const raw = String(orderId || "").trim();
  if (/^DI[a-f0-9]{30}$/i.test(raw)) {
    return { kind: "digital", label: "Đơn vật phẩm số" };
  }
  if (/^[a-f0-9]{32}$/i.test(raw)) {
    return { kind: "membership", label: "Đơn hội viên" };
  }
  return { kind: "unknown", label: "Đơn thanh toán" };
}

export function formatAlertEnvironment(env: string | null | undefined): {
  label: string;
  fullLabel: string;
  tone: PaymentAlertEnvTone;
} {
  const raw = String(env || "").trim();
  const normalized = raw.toLowerCase();
  if (normalized === "production") {
    return {
      label: "Thực tế",
      fullLabel: "Thực tế (Production)",
      tone: "prod",
    };
  }
  if (normalized === "sandbox") {
    return {
      label: "Thử nghiệm",
      fullLabel: "Thử nghiệm (Sandbox)",
      tone: "sandbox",
    };
  }
  return {
    label: raw || "Không rõ",
    fullLabel: raw || "Không rõ",
    tone: "legacy",
  };
}

export function validateAlertResolutionNote(rawNote: string): {
  length: number;
  remaining: number;
  valid: boolean;
  tooLong: boolean;
  helperText: string;
} {
  const length = String(rawNote || "").trim().length;
  const remaining = Math.max(0, ALERT_NOTE_MIN - length);
  const tooLong = length > ALERT_NOTE_MAX;
  const valid = length >= ALERT_NOTE_MIN && !tooLong;

  let helperText = "";
  if (tooLong) {
    helperText = `Vượt quá giới hạn (${length.toLocaleString("vi-VN")}/${ALERT_NOTE_MAX.toLocaleString("vi-VN")} ký tự).`;
  } else if (remaining > 0) {
    helperText = `Cần thêm ${remaining} ký tự để đạt tối thiểu ${ALERT_NOTE_MIN} ký tự (${length}/${ALERT_NOTE_MAX.toLocaleString("vi-VN")}).`;
  } else {
    helperText = `Đủ điều kiện lưu (${length.toLocaleString("vi-VN")}/${ALERT_NOTE_MAX.toLocaleString("vi-VN")} ký tự).`;
  }

  return { length, remaining, valid, tooLong, helperText };
}

export function formatAlertResultRange(
  page: number,
  pageSize: number,
  total: number,
  visibleCount: number,
): string {
  if (total <= 0 || visibleCount <= 0) return "0 cảnh báo";
  const safePage = Math.max(1, page);
  const safePageSize = Math.max(1, pageSize);
  const start = (safePage - 1) * safePageSize + 1;
  const end = Math.min(total, start + visibleCount - 1);
  return `Hiển thị ${start.toLocaleString("vi-VN")}–${end.toLocaleString("vi-VN")} / ${total.toLocaleString("vi-VN")} cảnh báo`;
}

export function matchesAlertQuickFilter(
  alert: {
    order_id: string;
    transaction_id: string;
    event_type: string;
    environment: string;
    resolution_note?: string | null;
  },
  keyword: string,
): boolean {
  const q = String(keyword || "").trim().toLowerCase();
  if (!q) return true;
  const haystack = [
    alert.order_id,
    alert.transaction_id,
    alert.event_type,
    alert.environment,
    alert.resolution_note ?? "",
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(q);
}

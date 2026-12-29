export type NotificationAudience =
  | "TARGET_EMAIL"
  | "ACTIVE_MEMBERS"
  | "ALL_ACTIVE";

export type NotificationAudienceFilter = "ALL" | NotificationAudience;

export interface BroadcastRow {
  id: string;
  target_id: string;
  created_at: string;
  details: {
    campaignId?: string;
    audience?: string;
    targetEmail?: string | null;
    recipientCount?: number;
    title?: string;
    message?: string;
  };
  users: {
    full_name: string;
    email: string;
  };
}

export interface NotificationTemplate {
  id: string;
  label: string;
  title: string;
  message: string;
}

export const NOTIF_TITLE_MIN = 3;
export const NOTIF_TITLE_MAX = 150;
export const NOTIF_MESSAGE_MIN = 10;
export const NOTIF_MESSAGE_MAX = 1500;

export const NOTIFICATION_TEMPLATES: NotificationTemplate[] = [
  {
    id: "maintenance",
    label: "Lịch bảo trì ngắn",
    title: "Thông báo bảo trì định kỳ hệ thống",
    message:
      "Tin Lắm Tâm Linh sẽ tạm bảo trì ngắn để nâng cấp độ ổn định. Mong bạn thông cảm và quay lại trải nghiệm sau ít phút.",
  },
  {
    id: "feature-update",
    label: "Cập nhật tính năng mới",
    title: "Tin Lắm Tâm Linh vừa cập nhật nội dung mới",
    message:
      "Chúng tôi đã bổ sung tư liệu văn hóa và cải thiện trải nghiệm tra cứu trên ứng dụng. Mời bạn ghé thăm và khám phá.",
  },
  {
    id: "support-reply",
    label: "Hỗ trợ tài khoản",
    title: "Phản hồi về yêu cầu hỗ trợ của bạn",
    message:
      "Đội ngũ quản trị đã tiếp nhận và xử lý yêu cầu liên quan tới tài khoản của bạn. Nếu cần hỗ trợ thêm, hãy phản hồi qua kênh liên hệ chính thức.",
  },
];

export function formatNotificationAudienceInfo(
  audience: string | null | undefined,
): {
  label: string;
  shortLabel: string;
  scopeNote: string;
  tone: "target" | "members" | "all";
  requiresConfirm: boolean;
} {
  const raw = String(audience || "").trim();
  const upper = raw.toUpperCase();
  if (upper === "TARGET_EMAIL") {
    return {
      label: "Một email cụ thể",
      shortLabel: "Email cụ thể",
      scopeNote:
        "Chỉ gửi vào hộp thư trong ứng dụng của một tài khoản khớp email.",
      tone: "target",
      requiresConfirm: false,
    };
  }
  if (upper === "ACTIVE_MEMBERS") {
    return {
      label: "Hội viên Tâm An còn hạn",
      shortLabel: "Hội viên Tâm An",
      scopeNote:
        "Gửi tới toàn bộ tài khoản đang có gói Hội viên Tâm An còn hiệu lực. Yêu cầu xác nhận trước khi gửi.",
      tone: "members",
      requiresConfirm: true,
    };
  }
  if (upper === "ALL_ACTIVE") {
    return {
      label: "Tất cả tài khoản hoạt động",
      shortLabel: "Toàn hệ thống",
      scopeNote:
        "Phát thông báo diện rộng tới mọi tài khoản đang hoạt động. Hãy rà soát kỹ nội dung và xác nhận trước khi gửi.",
      tone: "all",
      requiresConfirm: true,
    };
  }
  return {
    label: raw || "Không rõ",
    shortLabel: raw || "Khác",
    scopeNote: "",
    tone: "target",
    requiresConfirm: true,
  };
}

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateNotificationDraft(draft: {
  audience: NotificationAudience;
  targetEmail: string;
  title: string;
  message: string;
}): {
  valid: boolean;
  error: string;
  titleLength: number;
  titleRemaining: number;
  messageLength: number;
  messageRemaining: number;
  emailValid: boolean;
} {
  const titleTrimmed = String(draft.title || "").trim();
  const messageTrimmed = String(draft.message || "").trim();
  const emailTrimmed = String(draft.targetEmail || "").trim();

  const titleLength = titleTrimmed.length;
  const titleRemaining = Math.max(0, NOTIF_TITLE_MIN - titleLength);
  const messageLength = messageTrimmed.length;
  const messageRemaining = Math.max(0, NOTIF_MESSAGE_MIN - messageLength);
  const emailValid =
    draft.audience !== "TARGET_EMAIL" ||
    (emailTrimmed.length <= 255 && SIMPLE_EMAIL_RE.test(emailTrimmed));

  let error = "";
  if (!emailValid) {
    error = "Vui lòng nhập email người nhận hợp lệ.";
  } else if (titleLength < NOTIF_TITLE_MIN || titleLength > NOTIF_TITLE_MAX) {
    error = `Tiêu đề cần từ ${NOTIF_TITLE_MIN} đến ${NOTIF_TITLE_MAX} ký tự.`;
  } else if (
    messageLength < NOTIF_MESSAGE_MIN ||
    messageLength > NOTIF_MESSAGE_MAX
  ) {
    error = `Nội dung cần từ ${NOTIF_MESSAGE_MIN} đến ${NOTIF_MESSAGE_MAX.toLocaleString("vi-VN")} ký tự.`;
  }

  return {
    valid: !error,
    error,
    titleLength,
    titleRemaining,
    messageLength,
    messageRemaining,
    emailValid,
  };
}

export function summarizeBroadcastHistory(items: BroadcastRow[]): {
  visibleCount: number;
  totalRecipients: number;
  massBroadcastCount: number;
  latestSentAt: string | null;
} {
  let totalRecipients = 0;
  let massBroadcastCount = 0;
  let latestMs = -Infinity;
  let latestSentAt: string | null = null;

  for (const item of items) {
    totalRecipients += Number(item.details?.recipientCount || 0);
    if (
      item.details?.audience === "ACTIVE_MEMBERS" ||
      item.details?.audience === "ALL_ACTIVE"
    ) {
      massBroadcastCount += 1;
    }
    const parsedMs = new Date(item.created_at).getTime();
    if (!Number.isNaN(parsedMs) && parsedMs > latestMs) {
      latestMs = parsedMs;
      latestSentAt = item.created_at;
    }
  }

  return {
    visibleCount: items.length,
    totalRecipients,
    massBroadcastCount,
    latestSentAt,
  };
}

export function filterBroadcastHistory<T extends BroadcastRow>(
  items: T[],
  audienceFilter: NotificationAudienceFilter,
  keyword: string,
): T[] {
  const q = String(keyword || "").trim().toLowerCase();
  return items.filter((item) => {
    if (
      audienceFilter !== "ALL" &&
      item.details?.audience !== audienceFilter
    ) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      item.details?.title ?? "",
      item.details?.message ?? "",
      item.details?.targetEmail ?? "",
      item.details?.campaignId ?? "",
      item.users?.full_name ?? "",
      item.users?.email ?? "",
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function formatBroadcastResultRange(
  page: number,
  pageSize: number,
  total: number,
  visibleCount: number,
): string {
  if (total <= 0 || visibleCount <= 0) return "0 đợt thông báo";
  const safePage = Math.max(1, page);
  const safePageSize = Math.max(1, pageSize);
  const start = (safePage - 1) * safePageSize + 1;
  const end = Math.min(total, start + visibleCount - 1);
  return `Hiển thị ${start.toLocaleString("vi-VN")}–${end.toLocaleString("vi-VN")} / ${total.toLocaleString("vi-VN")} đợt gửi`;
}

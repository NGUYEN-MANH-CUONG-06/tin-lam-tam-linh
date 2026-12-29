export type AuditCategory = "content" | "commerce" | "system";

export type AuditCategoryFilter = "ALL" | AuditCategory;

export type AuditTone = "info" | "success" | "warning" | "danger";

export interface AuditLogEntry {
  id: string;
  action: string;
  target_type: string;
  target_id: string;
  details: Record<string, unknown> | null;
  created_at: string;
  users?: { full_name?: string | null } | null;
}

export interface AuditDetailsSummary {
  lines: string[];
  note: string | null;
  fieldLabels: string[];
}

const EDITORIAL_STATUS_VI: Record<string, string> = {
  DRAFT: "Bản nháp",
  IN_REVIEW: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  PUBLISHED: "Đang công khai",
  HIDDEN: "Đã ẩn",
  REVOKED: "Đã thu hồi",
  OPEN: "Cần xử lý",
  RESOLVED: "Đã xử lý",
  NEW: "Đã tiếp nhận",
  REVIEWING: "Đang xem xét",
  CLOSED: "Đã đóng",
  ACTIVE: "Hoạt động",
  INACTIVE: "Tạm khóa",
  BANNED: "Bị cấm",
  PENDING_EMAIL_VERIFICATION: "Chờ xác minh email",
  CANCELLED: "Đã hủy",
  EXPIRED: "Hết hạn",
};

const ROLE_VI: Record<string, string> = {
  USER: "Người dùng",
  EDITOR: "Biên tập viên",
  ADMIN: "Quản trị viên",
};

const AUDIENCE_VI: Record<string, string> = {
  ALL_ACTIVE: "Tất cả tài khoản hoạt động",
  ACTIVE_MEMBERS: "Hội viên Tâm An còn hạn",
  TARGET_EMAIL: "Một email cụ thể",
};

const FIELD_LABELS: Record<string, string> = {
  title: "Tiêu đề",
  name: "Tên",
  content: "Nội dung",
  description: "Mô tả",
  source: "Nguồn tham khảo",
  source_locator: "Vị trí nguồn",
  region: "Vùng miền",
  category: "Danh mục",
  image_url: "Ảnh minh họa",
  language_style: "Văn tự",
  ritual_id: "Nghi lễ liên kết",
  editorial_metadata: "Hồ sơ biên tập",
  editorial_status: "Trạng thái duyệt",
  active: "Hiển thị",
  verified: "Thẩm định",
  slug: "Đường dẫn slug",
  occasion: "Dịp thực hiện",
  steps: "Các bước",
  offerings: "Lễ vật",
  lunar_day: "Ngày âm",
  lunar_month: "Tháng âm",
  solar_date: "Ngày dương",
  xam_type: "Bộ thẻ xăm",
  fortune_level: "Điềm quẻ",
  poem: "Thơ quẻ",
  interpretation: "Diễn giải",
  partner_name: "Tên đối tác",
  purchase_url: "Liên kết đối tác",
};

export function describeAuditAction(action: string | null | undefined): {
  label: string;
  category: AuditCategory;
  tone: AuditTone;
} {
  const raw = String(action || "").trim();
  const map: Record<
    string,
    { label: string; category: AuditCategory; tone: AuditTone }
  > = {
    CONTENT_CREATED: {
      label: "Tạo bản thảo nội dung",
      category: "content",
      tone: "info",
    },
    CONTENT_EDITED: {
      label: "Chỉnh sửa nội dung",
      category: "content",
      tone: "info",
    },
    CONTENT_REVIEW_UPDATED: {
      label: "Cập nhật thẩm định",
      category: "content",
      tone: "success",
    },
    CONTENT_VISIBILITY_UPDATED: {
      label: "Cập nhật hiển thị",
      category: "content",
      tone: "info",
    },
    CONTENT_WITHDRAWN_TO_DRAFT: {
      label: "Rút về bản nháp",
      category: "content",
      tone: "warning",
    },
    CONTENT_CHANGES_REQUESTED: {
      label: "Yêu cầu chỉnh sửa",
      category: "content",
      tone: "warning",
    },
    CONTENT_APPROVAL_REVOKED: {
      label: "Thu hồi duyệt",
      category: "content",
      tone: "danger",
    },
    XAM_CATALOG_PUBLISHED: {
      label: "Phát hành bộ 100 quẻ Xăm",
      category: "content",
      tone: "success",
    },
    PAYMENT_RECONCILE_REQUEST: {
      label: "Đối soát đơn SePay",
      category: "commerce",
      tone: "info",
    },
    PAYMENT_REVIEW_RESOLVED: {
      label: "Xử lý thanh toán thừa",
      category: "commerce",
      tone: "success",
    },
    PAYMENT_ALERT_RESOLVED: {
      label: "Đóng cảnh báo thanh toán",
      category: "commerce",
      tone: "success",
    },
    ADMIN_MEMBERSHIP_GRANTED: {
      label: "Cấp / gia hạn hội viên",
      category: "commerce",
      tone: "success",
    },
    ADMIN_MEMBERSHIP_CANCELLED: {
      label: "Hủy gói hội viên",
      category: "commerce",
      tone: "danger",
    },
    PARTNERSHIP_STATUS_CHANGED: {
      label: "Cập nhật đề xuất hợp tác",
      category: "commerce",
      tone: "info",
    },
    PARTNER_GIFT_CREATED: {
      label: "Tạo hộp quà đối tác",
      category: "commerce",
      tone: "info",
    },
    PARTNER_GIFT_UPDATED: {
      label: "Cập nhật hộp quà đối tác",
      category: "commerce",
      tone: "info",
    },
    USER_STATUS_CHANGED: {
      label: "Đổi trạng thái tài khoản",
      category: "system",
      tone: "warning",
    },
    TEAM_ROLE_CHANGED: {
      label: "Phân quyền tài khoản nhóm",
      category: "system",
      tone: "warning",
    },
    SYSTEM_NOTIFICATION_SENT: {
      label: "Gửi thông báo hệ thống",
      category: "system",
      tone: "info",
    },
  };
  return (
    map[raw] || {
      label: raw || "Thao tác quản trị",
      category: "system",
      tone: "info",
    }
  );
}

export function formatAuditTargetType(
  targetType: string | null | undefined,
): string {
  const raw = String(targetType || "").trim();
  const labels: Record<string, string> = {
    culture_articles: "Kho văn hóa",
    calendar_events: "Lịch sự kiện",
    xin_xam: "Thẻ xin xăm",
    xin_xam_catalog: "Bộ 100 quẻ Xăm",
    rituals: "Nghi lễ",
    prayers: "Văn khấn",
    signal_messages: "Lời chiêm nghiệm",
    signals: "Lời chiêm nghiệm",
    users: "Tài khoản",
    subscriptions: "Gói hội viên",
    payment_orders: "Đơn hội viên",
    digital_orders: "Đơn vật phẩm",
    payment_alerts: "Cảnh báo thanh toán",
    partnership_requests: "Đề xuất hợp tác",
    partner_gifts: "Hộp quà đối tác",
    notifications: "Thông báo hệ thống",
  };
  return labels[raw] || raw || "Hệ thống";
}

export function formatAuditFieldName(field: string): string {
  const key = String(field || "").trim();
  return FIELD_LABELS[key] || key;
}

function stateLabel(value: unknown): string {
  const raw = String(value ?? "");
  return EDITORIAL_STATUS_VI[raw] || raw;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function summarizeAuditDetails(
  details: Record<string, unknown> | null | undefined,
): AuditDetailsSummary {
  const obj = asRecord(details);
  if (!obj) {
    return {
      lines: ["Đã ghi nhận thay đổi hệ thống."],
      note: null,
      fieldLabels: [],
    };
  }

  const lines: string[] = [];
  const fieldLabels: string[] = [];

  const before = asRecord(obj.before);
  const after = asRecord(obj.after);

  if (before || after) {
    if (
      after?.editorial_status !== undefined &&
      before?.editorial_status !== after.editorial_status
    ) {
      lines.push(
        before?.editorial_status !== undefined
          ? `Trạng thái duyệt: ${stateLabel(before.editorial_status)} → ${stateLabel(after.editorial_status)}`
          : `Trạng thái duyệt: ${stateLabel(after.editorial_status)}`,
      );
    }
    if (
      typeof after?.active === "boolean" &&
      before?.active !== after.active
    ) {
      lines.push(
        typeof before?.active === "boolean"
          ? `Hiển thị: ${before.active ? "Bật" : "Tắt"} → ${after.active ? "Bật" : "Tắt"}`
          : `Hiển thị: ${after.active ? "Bật" : "Tắt"}`,
      );
    }
    if (
      typeof after?.verified === "boolean" &&
      before?.verified !== after.verified
    ) {
      lines.push(
        typeof before?.verified === "boolean"
          ? `Thẩm định: ${before.verified ? "Đã duyệt" : "Chưa duyệt"} → ${after.verified ? "Đã duyệt" : "Chưa duyệt"}`
          : `Thẩm định: ${after.verified ? "Đã duyệt" : "Chưa duyệt"}`,
      );
    }
    if (after?.role !== undefined && before?.role !== after.role) {
      const prevR =
        before?.role !== undefined
          ? ROLE_VI[String(before.role)] || String(before.role)
          : "";
      const nextR = ROLE_VI[String(after.role)] || String(after.role);
      lines.push(prevR ? `Vai trò: ${prevR} → ${nextR}` : `Vai trò: ${nextR}`);
    }
  }

  if (obj.previousStatus !== undefined && obj.nextStatus !== undefined) {
    lines.push(
      `Trạng thái: ${stateLabel(obj.previousStatus)} → ${stateLabel(obj.nextStatus)}`,
    );
  }
  if (obj.previousRole !== undefined && obj.nextRole !== undefined) {
    const prevR = ROLE_VI[String(obj.previousRole)] || String(obj.previousRole);
    const nextR = ROLE_VI[String(obj.nextRole)] || String(obj.nextRole);
    lines.push(`Vai trò: ${prevR} → ${nextR}`);
  }
  if (
    typeof obj.previousActive === "boolean" &&
    typeof obj.nextActive === "boolean"
  ) {
    lines.push(
      `Hiển thị: ${obj.previousActive ? "Bật" : "Tắt"} → ${obj.nextActive ? "Bật" : "Tắt"}`,
    );
  }
  if (obj.previousVersion !== undefined && obj.nextVersion !== undefined) {
    lines.push(`Phiên bản: v${obj.previousVersion} → v${obj.nextVersion}`);
  }

  if (Array.isArray(obj.fields) && obj.fields.length > 0) {
    for (const f of obj.fields) {
      if (typeof f === "string" && f.trim()) {
        fieldLabels.push(formatAuditFieldName(f));
      }
    }
    if (fieldLabels.length > 0) {
      lines.push(`Đã cập nhật ${fieldLabels.length} trường dữ liệu.`);
    }
  }

  if (typeof obj.orderId === "string" && obj.orderId.trim()) {
    lines.push(`Mã đơn liên quan: ${obj.orderId.trim()}`);
  }
  if (typeof obj.planCode === "string" && obj.planCode.trim()) {
    const planLabel =
      obj.planCode === "TAM_AN_YEARLY"
        ? "Tâm An năm"
        : obj.planCode === "TAM_AN_MONTHLY"
          ? "Tâm An tháng"
          : obj.planCode;
    const daysText =
      typeof obj.days === "number" ? ` (+${obj.days} ngày)` : "";
    lines.push(`Gói hội viên: ${planLabel}${daysText}`);
  }
  if (typeof obj.recipientCount === "number") {
    const audLabel =
      AUDIENCE_VI[String(obj.audience || "")] || String(obj.audience || "");
    const titleText =
      typeof obj.title === "string" && obj.title.trim()
        ? ` — "${obj.title.trim()}"`
        : "";
    lines.push(
      `Đã gửi tới ${obj.recipientCount.toLocaleString("vi-VN")} tài khoản${audLabel ? ` (${audLabel})` : ""}${titleText}`,
    );
  }
  if (typeof obj.recordCount === "number") {
    lines.push(
      `Phát hành ${obj.recordCount.toLocaleString("vi-VN")} bản ghi trong bộ danh mục.`,
    );
  }
  if (typeof obj.name === "string" && obj.name.trim()) {
    const partnerText =
      typeof obj.partnerName === "string" && obj.partnerName.trim()
        ? ` · Đối tác: ${obj.partnerName.trim()}`
        : "";
    lines.push(`Sản phẩm: ${obj.name.trim()}${partnerText}`);
  }

  const rawNote =
    obj.reviewNote ?? obj.reason ?? obj.resolutionNote ?? obj.note ?? null;
  const note =
    typeof rawNote === "string" && rawNote.trim() ? rawNote.trim() : null;

  if (lines.length === 0) {
    lines.push("Đã ghi nhận thay đổi hệ thống.");
  }

  return { lines, note, fieldLabels };
}

export function countAuditCategories(items: AuditLogEntry[]): {
  totalVisible: number;
  content: number;
  commerce: number;
  system: number;
} {
  const counts = {
    totalVisible: items.length,
    content: 0,
    commerce: 0,
    system: 0,
  };
  for (const item of items) {
    const cat = describeAuditAction(item.action).category;
    counts[cat] += 1;
  }
  return counts;
}

export function filterAuditEntries<T extends AuditLogEntry>(
  items: T[],
  category: AuditCategoryFilter,
  keyword: string,
): T[] {
  const q = String(keyword || "").trim().toLowerCase();
  return items.filter((item) => {
    const actionInfo = describeAuditAction(item.action);
    if (category !== "ALL" && actionInfo.category !== category) {
      return false;
    }
    if (!q) return true;
    const summary = summarizeAuditDetails(item.details);
    const haystack = [
      item.users?.full_name ?? "",
      item.action,
      actionInfo.label,
      item.target_type,
      formatAuditTargetType(item.target_type),
      item.target_id,
      summary.lines.join(" "),
      summary.note ?? "",
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function escapeAuditCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

export function formatAuditResultRange(
  page: number,
  pageSize: number,
  total: number,
  visibleCount: number,
): string {
  if (total <= 0 || visibleCount <= 0) return "0 bản ghi nhật ký";
  const safePage = Math.max(1, page);
  const safePageSize = Math.max(1, pageSize);
  const start = (safePage - 1) * safePageSize + 1;
  const end = Math.min(total, start + visibleCount - 1);
  return `Hiển thị ${start.toLocaleString("vi-VN")}–${end.toLocaleString("vi-VN")} / ${total.toLocaleString("vi-VN")} bản ghi`;
}

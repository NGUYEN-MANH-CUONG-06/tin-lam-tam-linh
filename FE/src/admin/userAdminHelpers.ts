export type AdminUserRole = "USER" | "EDITOR" | "ADMIN";

export type AdminUserStatus =
  | "ACTIVE"
  | "PENDING_EMAIL_VERIFICATION"
  | "INACTIVE"
  | "BANNED";

export type AdminUserRoleFilter = "ALL" | AdminUserRole;

export type AdminUserStatusFilter = "ALL" | AdminUserStatus;

export const USER_REASON_MIN = 8;
export const USER_REASON_MAX = 500;

export function formatUserRoleInfo(role: string | null | undefined): {
  label: string;
  tone: "user" | "editor" | "admin";
} {
  const raw = String(role || "").trim();
  const upper = raw.toUpperCase();
  if (upper === "USER") return { label: "Người dùng", tone: "user" };
  if (upper === "EDITOR") return { label: "Biên tập viên", tone: "editor" };
  if (upper === "ADMIN") return { label: "Quản trị viên", tone: "admin" };
  return { label: raw || "Không rõ", tone: "user" };
}

export function formatUserStatusInfo(status: string | null | undefined): {
  label: string;
  tone: "active" | "pending" | "inactive" | "banned";
} {
  const raw = String(status || "").trim();
  const upper = raw.toUpperCase();
  if (upper === "ACTIVE") return { label: "Hoạt động", tone: "active" };
  if (upper === "PENDING_EMAIL_VERIFICATION") {
    return { label: "Chờ xác minh email", tone: "pending" };
  }
  if (upper === "INACTIVE") return { label: "Tạm khóa", tone: "inactive" };
  if (upper === "BANNED") return { label: "Bị cấm", tone: "banned" };
  return { label: raw || "Không rõ", tone: "inactive" };
}

export function formatUserPlanLabel(
  planCode: string | null | undefined,
  planName?: string | null,
): string {
  const upper = String(planCode || "").trim().toUpperCase();
  if (upper === "TAM_AN_MONTHLY") return "Tâm An tháng";
  if (upper === "TAM_AN_YEARLY") return "Tâm An năm";
  return (
    String(planName || "").trim() ||
    String(planCode || "").trim() ||
    "Hội viên"
  );
}

export function validateUserStatusReason(rawReason: string): {
  length: number;
  remaining: number;
  valid: boolean;
  tooLong: boolean;
  helperText: string;
} {
  const length = String(rawReason || "").trim().length;
  const remaining = Math.max(0, USER_REASON_MIN - length);
  const tooLong = length > USER_REASON_MAX;
  const valid = length >= USER_REASON_MIN && !tooLong;

  let helperText = "";
  if (tooLong) {
    helperText = `Vượt quá giới hạn (${length}/${USER_REASON_MAX} ký tự).`;
  } else if (remaining > 0) {
    helperText = `Cần thêm ${remaining} ký tự để đạt tối thiểu ${USER_REASON_MIN} (${length}/${USER_REASON_MAX}).`;
  } else {
    helperText = `Đủ điều kiện lưu (${length}/${USER_REASON_MAX} ký tự).`;
  }

  return { length, remaining, valid, tooLong, helperText };
}

export function formatUserResultRange(
  page: number,
  pageSize: number,
  total: number,
  visibleCount: number,
): string {
  if (total <= 0 || visibleCount <= 0) return "0 tài khoản";
  const safePage = Math.max(1, page);
  const safePageSize = Math.max(1, pageSize);
  const start = (safePage - 1) * safePageSize + 1;
  const end = Math.min(total, start + visibleCount - 1);
  return `Hiển thị ${start.toLocaleString("vi-VN")}–${end.toLocaleString("vi-VN")} / ${total.toLocaleString("vi-VN")} tài khoản`;
}

export type TeamRole = "USER" | "EDITOR" | "ADMIN";

export type TeamRoleFilter = "ALL" | "ADMIN" | "EDITOR";

export interface TeamMemberRecord {
  id: string;
  full_name: string;
  email: string;
  role: TeamRole;
  status: string;
}

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateTeamInviteEmail(
  rawEmail: string,
  existingMembers: TeamMemberRecord[],
): {
  valid: boolean;
  alreadyInTeam: boolean;
  message: string;
} {
  const normalized = String(rawEmail || "").trim().toLowerCase();
  if (!normalized) {
    return { valid: false, alreadyInTeam: false, message: "" };
  }
  if (normalized.length > 255 || !SIMPLE_EMAIL_RE.test(normalized)) {
    return {
      valid: false,
      alreadyInTeam: false,
      message: "Vui lòng nhập đúng định dạng email thành viên.",
    };
  }
  const existing = existingMembers.find(
    (member) => String(member.email || "").trim().toLowerCase() === normalized,
  );
  if (existing?.role === "ADMIN") {
    return {
      valid: false,
      alreadyInTeam: true,
      message: "Tài khoản này đã là Quản trị viên trong nhóm.",
    };
  }
  if (existing?.role === "EDITOR") {
    return {
      valid: false,
      alreadyInTeam: true,
      message: "Tài khoản này đã có quyền Biên tập viên.",
    };
  }
  return { valid: true, alreadyInTeam: false, message: "" };
}

export function summarizeTeamMembers(members: TeamMemberRecord[]): {
  total: number;
  admins: number;
  editors: number;
  activeCount: number;
} {
  let admins = 0;
  let editors = 0;
  let activeCount = 0;
  for (const member of members) {
    if (member.role === "ADMIN") admins += 1;
    else if (member.role === "EDITOR") editors += 1;
    if (member.status === "ACTIVE") activeCount += 1;
  }
  return {
    total: members.length,
    admins,
    editors,
    activeCount,
  };
}

export function filterTeamMembers<T extends TeamMemberRecord>(
  members: T[],
  roleFilter: TeamRoleFilter,
  keyword: string,
): T[] {
  const q = String(keyword || "").trim().toLowerCase();
  return members.filter((member) => {
    if (roleFilter !== "ALL" && member.role !== roleFilter) return false;
    if (!q) return true;
    const haystack = [member.full_name, member.email, member.id]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function formatTeamResultRange(
  total: number,
  visibleCount: number,
): string {
  if (total <= 0) return "0 nhân sự nội bộ";
  if (visibleCount === total) {
    return `Hiển thị toàn bộ ${total.toLocaleString("vi-VN")} nhân sự nội bộ`;
  }
  return `Đang hiển thị ${visibleCount.toLocaleString("vi-VN")} / ${total.toLocaleString("vi-VN")} nhân sự nội bộ`;
}

export type PartnershipStatus = "NEW" | "REVIEWING" | "CLOSED";

export type PartnershipStatusFilter = "ALL" | PartnershipStatus;

export interface PartnershipEntry {
  id: string;
  organization: string;
  message: string;
  status: PartnershipStatus;
  created_at?: string;
  updated_at?: string;
  users?: { email: string };
}

export function formatPartnershipStatusInfo(
  status: string | null | undefined,
): {
  label: string;
  tone: "new" | "reviewing" | "closed";
} {
  const raw = String(status || "").trim();
  const upper = raw.toUpperCase();
  if (upper === "NEW") {
    return { label: "Đã tiếp nhận", tone: "new" };
  }
  if (upper === "REVIEWING") {
    return { label: "Đang xem xét", tone: "reviewing" };
  }
  if (upper === "CLOSED") {
    return { label: "Đã đóng", tone: "closed" };
  }
  return { label: raw || "Không rõ", tone: "closed" };
}

export function countPartnershipStatuses(
  items: Array<{ status: PartnershipStatus }>,
): {
  totalVisible: number;
  NEW: number;
  REVIEWING: number;
  CLOSED: number;
} {
  const counts = {
    totalVisible: items.length,
    NEW: 0,
    REVIEWING: 0,
    CLOSED: 0,
  };
  for (const item of items) {
    if (item.status === "NEW") counts.NEW += 1;
    else if (item.status === "REVIEWING") counts.REVIEWING += 1;
    else if (item.status === "CLOSED") counts.CLOSED += 1;
  }
  return counts;
}

export function filterPartnershipEntries<T extends PartnershipEntry>(
  items: T[],
  statusFilter: PartnershipStatusFilter,
  keyword: string,
): T[] {
  const q = String(keyword || "").trim().toLowerCase();
  return items.filter((item) => {
    if (statusFilter !== "ALL" && item.status !== statusFilter) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      item.organization,
      item.users?.email ?? "",
      item.message,
      item.id,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function buildPartnershipReplyMailto(
  email: string | null | undefined,
  organization: string | null | undefined,
): string | null {
  const cleanEmail = String(email || "").trim();
  if (!cleanEmail || !cleanEmail.includes("@")) return null;
  const cleanOrg = String(organization || "").trim() || "Tin Lắm Tâm Linh";
  return `mailto:${encodeURIComponent(cleanEmail)}?subject=${encodeURIComponent(`Phản hồi đề xuất hợp tác — ${cleanOrg}`)}`;
}

export function formatPartnershipResultRange(
  page: number,
  pageSize: number,
  total: number,
  visibleCount: number,
): string {
  if (total <= 0 || visibleCount <= 0) return "0 đề xuất";
  const safePage = Math.max(1, page);
  const safePageSize = Math.max(1, pageSize);
  const start = (safePage - 1) * safePageSize + 1;
  const end = Math.min(total, start + visibleCount - 1);
  return `Hiển thị ${start.toLocaleString("vi-VN")}–${end.toLocaleString("vi-VN")} / ${total.toLocaleString("vi-VN")} đề xuất`;
}

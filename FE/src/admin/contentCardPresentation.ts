import { editorialStatusLabel as sharedEditorialStatusLabel } from "../../../shared/editorial-workflow.mjs";

type ContentCardRow = {
  editorial_status?: string;
  verified?: boolean;
  active?: boolean;
  category?: unknown;
  xam_type?: unknown;
  occasion?: unknown;
  target_type?: unknown;
};

export type ContentCardStatus = {
  label: string;
  variant: "verified" | "pending" | "published" | "hidden";
};

export function getContentCardStatus(row: ContentCardRow): ContentCardStatus {
  const status = String(row.editorial_status || "DRAFT");
  const variants: Record<string, ContentCardStatus["variant"]> = {
    DRAFT: "pending",
    IN_REVIEW: "pending",
    APPROVED: "verified",
    PUBLISHED: "published",
    HIDDEN: "hidden",
    REVOKED: "hidden",
  };
  return {
    label: status === "REVOKED"
      ? `${sharedEditorialStatusLabel(status)} (dữ liệu cũ)`
      : sharedEditorialStatusLabel(status),
    variant: variants[status] || "pending",
  };
}

export function getContentCardCategory(section: string, row: ContentCardRow): string {
  const value = section === "rituals"
    ? row.category
    : row.category ?? row.xam_type ?? row.occasion ?? row.target_type ?? "Tư liệu";
  return typeof value === "string" ? value.trim() : "";
}

export function getPublicVisibilityStatus(row: ContentCardRow): ContentCardStatus {
  const status = String(row.editorial_status || "DRAFT");
  if (status === "PUBLISHED") {
    return { label: "Đang công khai", variant: "published" };
  }
  if (status === "HIDDEN") {
    return { label: "Đã ẩn", variant: "hidden" };
  }
  return { label: "Chưa công khai", variant: "hidden" };
}

export function formatContentResultRange(
  page: number,
  pageSize: number,
  total: number,
  visibleCount: number,
): string {
  if (total <= 0 || visibleCount <= 0) return "0 mục";
  const start = (Math.max(1, page) - 1) * Math.max(1, pageSize) + 1;
  const end = Math.min(total, start + visibleCount - 1);
  return `Hiển thị ${start.toLocaleString("vi-VN")}–${end.toLocaleString("vi-VN")} / ${total.toLocaleString("vi-VN")} mục`;
}

export function getContentFilterLabel(filter: string): string {
  const labels: Record<string, string> = {
    all: "Tất cả",
    DRAFT: "Bản nháp",
    IN_REVIEW: "Chờ duyệt",
    APPROVED: "Đã duyệt",
    PUBLISHED: "Đang công khai",
    HIDDEN: "Đã ẩn",
    REVOKED: "Đã thu hồi",
    needs_source: "Chưa có URL nguồn",
  };
  return labels[filter] || filter;
}

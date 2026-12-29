export interface MembershipInterestRow {
  id: string;
  email: string;
  created_at: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function summarizeMembershipInterests(
  items: MembershipInterestRow[],
  now = new Date(),
): {
  recent7dCount: number;
  uniqueDomains: number;
  latestCreatedAt: string | null;
} {
  let recent7dCount = 0;
  let latestMs = -Infinity;
  let latestCreatedAt: string | null = null;
  const domains = new Set<string>();
  const nowMs = now.getTime();

  for (const item of items) {
    const email = String(item.email || "").trim().toLowerCase();
    const atIndex = email.indexOf("@");
    if (atIndex > 0 && atIndex < email.length - 1) {
      domains.add(email.slice(atIndex + 1));
    }

    const parsedMs = new Date(item.created_at).getTime();
    if (!Number.isNaN(parsedMs)) {
      const diffMs = nowMs - parsedMs;
      if (diffMs >= 0 && diffMs <= 7 * DAY_MS) {
        recent7dCount += 1;
      }
      if (parsedMs > latestMs) {
        latestMs = parsedMs;
        latestCreatedAt = item.created_at;
      }
    }
  }

  return {
    recent7dCount,
    uniqueDomains: domains.size,
    latestCreatedAt,
  };
}

export function buildInterestReplyMailto(
  email: string | null | undefined,
): string | null {
  const clean = String(email || "").trim();
  if (!clean || !clean.includes("@")) return null;
  return `mailto:${encodeURIComponent(clean)}?subject=${encodeURIComponent("Cập nhật thông tin Gói hội viên — Tin Lắm Tâm Linh")}`;
}

export function formatInterestEmailsForCopy(
  items: Array<{ email?: string | null }>,
): string {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const item of items) {
    const clean = String(item.email || "").trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(clean);
    }
  }
  return unique.join(", ");
}

export function escapeInterestCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

export function formatInterestResultRange(
  page: number,
  pageSize: number,
  total: number,
  visibleCount: number,
): string {
  if (total <= 0 || visibleCount <= 0) return "0 lượt đăng ký";
  const safePage = Math.max(1, page);
  const safePageSize = Math.max(1, pageSize);
  const start = (safePage - 1) * safePageSize + 1;
  const end = Math.min(total, start + visibleCount - 1);
  return `Hiển thị ${start.toLocaleString("vi-VN")}–${end.toLocaleString("vi-VN")} / ${total.toLocaleString("vi-VN")} lượt đăng ký`;
}

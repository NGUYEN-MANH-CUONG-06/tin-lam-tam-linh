export type ReviewSourceStatus = "has-source" | "group-authored" | "needs-source";

export interface ReviewQueueFilterableItem {
  id: string;
  sectionId: string;
  sectionLabel: string;
  title: string;
  category?: string;
  author?: string;
  source?: string | null;
  sourceStatus: ReviewSourceStatus;
  updated_at?: string;
  created_at?: string;
}

function asObj(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export function resolveReviewSourceStatus(
  record: Record<string, unknown>,
): ReviewSourceStatus {
  if (typeof record.source === "string" && /^https:\/\//i.test(record.source.trim())) {
    return "has-source";
  }

  const content = asObj(record.content);
  const contentProv = asObj(content?.provenance);
  const ritualProv = asObj(record.content_provenance);
  const editorialMeta = asObj(record.editorial_metadata);

  if (
    contentProv?.contentType === "GROUP_AUTHORED" ||
    ritualProv?.contentType === "GROUP_AUTHORED" ||
    editorialMeta?.contentType === "GROUP_AUTHORED"
  ) {
    return "group-authored";
  }

  return "needs-source";
}

function toTimestamp(value?: string): number {
  if (!value) return 0;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : 0;
}

export function sortPendingByNewest<
  T extends { updated_at?: string; created_at?: string },
>(items: T[]): T[] {
  return [...items].sort(
    (a, b) =>
      toTimestamp(b.updated_at || b.created_at) -
      toTimestamp(a.updated_at || a.created_at),
  );
}

export function filterPendingRecords<T extends ReviewQueueFilterableItem>(
  items: T[],
  options: { category: string; query: string; onlyNeedsSource: boolean },
): T[] {
  const q = options.query.trim().toLowerCase();
  return items.filter((item) => {
    if (options.category !== "all" && item.sectionId !== options.category) {
      return false;
    }
    if (options.onlyNeedsSource && item.sourceStatus !== "needs-source") {
      return false;
    }
    if (!q) return true;
    const haystack = [item.title, item.author, item.category, item.sectionLabel]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function formatFailedReposNotice(failedLabels: string[]): string {
  if (failedLabels.length === 0) return "";
  return `Chưa tải được kho: ${failedLabels.join(", ")}. Số liệu của các kho này chưa được tính vào tổng — hãy bấm Thử lại.`;
}

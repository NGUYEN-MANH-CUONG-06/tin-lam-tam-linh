import type { RitualGuideItem, RitualRegionKey } from "./ritualData";
import { reconcileChecklistProgress } from "./ritualChecklistProgress";
import { getRitualChecklistStorageKey } from "./ritualChecklistStorage";

export interface RitualFilterOption {
  key: string;
  label: string;
  count: number;
}

export interface RitualChecklistSummary {
  total: number;
  completed: number;
  status: "none" | "in-progress" | "done";
}

const CANONICAL_OCCASIONS: ReadonlyArray<{ key: string; label: string }> = [
  { key: "Rằm", label: "Rằm" },
  { key: "Mùng một", label: "Mùng một" },
  { key: "Tết Nguyên Đán", label: "Tết Nguyên Đán" },
  { key: "Dịp gia đình", label: "Dịp gia đình" },
  { key: "Động thổ", label: "Động thổ" },
];

const CANONICAL_REGIONS: ReadonlyArray<{ key: RitualRegionKey; label: string }> = [
  { key: "Bắc Bộ", label: "Bắc Bộ" },
  { key: "Trung Bộ", label: "Trung Bộ" },
  { key: "Nam Bộ", label: "Nam Bộ" },
  { key: "Thích ứng đa vùng", label: "Thích ứng đa vùng" },
];

export function normalizeRitualSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

export function buildRitualOccasionOptions(
  rituals: RitualGuideItem[],
): RitualFilterOption[] {
  const counts = new Map<string, number>();
  for (const item of rituals) {
    const key = (item.occasion || "").trim();
    if (!key || key === "all") continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const options: RitualFilterOption[] = [
    { key: "all", label: "Tất cả", count: rituals.length },
  ];
  const seen = new Set<string>(["all"]);

  for (const entry of CANONICAL_OCCASIONS) {
    seen.add(entry.key);
    options.push({
      key: entry.key,
      label: entry.label,
      count: counts.get(entry.key) ?? 0,
    });
  }

  for (const [key, count] of counts.entries()) {
    if (seen.has(key)) continue;
    seen.add(key);
    options.push({ key, label: key, count });
  }

  return options;
}

export function buildRitualRegionOptions(
  rituals: RitualGuideItem[],
): RitualFilterOption[] {
  const counts = new Map<string, number>();
  for (const item of rituals) {
    const key = item.region === "all" ? "Thích ứng đa vùng" : item.region;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return [
    { key: "all", label: "Tất cả vùng miền", count: rituals.length },
    ...CANONICAL_REGIONS.map((entry) => ({
      key: entry.key,
      label: entry.label,
      count: counts.get(entry.key) ?? 0,
    })),
  ];
}

export function getRitualChecklistSummary(
  ritual: RitualGuideItem,
  email?: string,
  storage?: Pick<Storage, "getItem">,
): RitualChecklistSummary {
  const checklists = ritual.detail?.checklists ?? [];
  const total = checklists.length;
  if (total === 0) {
    return { total: 0, completed: 0, status: "none" };
  }

  let checkedIds: string[] = [];
  const store =
    storage ?? (typeof localStorage !== "undefined" ? localStorage : undefined);
  if (store) {
    try {
      const raw = store.getItem(getRitualChecklistStorageKey(ritual.id, email));
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          checkedIds = parsed.filter(
            (value): value is string => typeof value === "string",
          );
        }
      }
    } catch {
      checkedIds = [];
    }
  }

  const reconciled = reconcileChecklistProgress(checkedIds, [], checklists);
  const completed = reconciled.checkedIds.length;
  const status =
    completed === 0 ? "none" : completed >= total ? "done" : "in-progress";

  return { total, completed, status };
}

export function selectRelatedRituals(
  current: RitualGuideItem,
  allRituals: RitualGuideItem[],
  limit = 3,
): RitualGuideItem[] {
  if (limit <= 0) return [];
  const safeLimit = Math.floor(limit);

  return allRituals
    .filter((item) => item.id !== current.id)
    .map((item, index) => {
      let score = 0;
      if (item.occasion && item.occasion === current.occasion) score += 2;
      if (item.region && item.region === current.region) score += 1;
      return { item, score, index };
    })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, safeLimit)
    .map((entry) => entry.item);
}

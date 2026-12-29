export type RitualOriginFilter = "all" | "group" | "external";

export type RitualChecklistFilter = "all" | "ready" | "missing";

export type RitualRegionFilter =
  | "all"
  | "NORTH"
  | "CENTRAL"
  | "SOUTH"
  | "NATIONWIDE";

export type RitualAdminRow = {
  occasion?: unknown;
  region?: unknown;
  category?: unknown;
  image_url?: unknown;
  source?: unknown;
  checklists?: unknown;
  content_provenance?: unknown;
};

const OCCASION_PREFIXES = [
  "dịp ",
  "tết ",
  "lễ ",
  "ngày ",
  "tháng ",
  "quanh năm",
  "hằng ",
  "hàng ",
];

export function isGroupAuthoredRitualRow(row: RitualAdminRow): boolean {
  const provenance =
    row.content_provenance && typeof row.content_provenance === "object"
      ? (row.content_provenance as Record<string, unknown>)
      : null;
  return provenance?.contentType === "GROUP_AUTHORED";
}

export function countUsableRitualChecklists(checklists: unknown): number {
  if (!Array.isArray(checklists)) return 0;
  let count = 0;
  for (const item of checklists) {
    if (!item || typeof item !== "object") continue;
    const entry = item as Record<string, unknown>;
    if (
      typeof entry.id === "string" &&
      entry.id.trim().length > 0 &&
      typeof entry.label === "string" &&
      entry.label.trim().length > 0
    ) {
      count += 1;
    }
  }
  return count;
}

export function formatRitualOccasionLabel(occasion: unknown): string {
  const trimmed = String(occasion || "").trim();
  if (!trimmed) return "Quanh năm";
  const lower = trimmed.toLocaleLowerCase("vi");
  if (OCCASION_PREFIXES.some((prefix) => lower.startsWith(prefix))) {
    return trimmed;
  }
  return `Dịp ${trimmed}`;
}

export function normalizeRitualRegion(
  region: unknown,
): Exclude<RitualRegionFilter, "all"> {
  const reg = String(region || "").toUpperCase();
  if (reg.includes("NORTH") || reg.includes("BẮC")) return "NORTH";
  if (reg.includes("CENTRAL") || reg.includes("TRUNG")) return "CENTRAL";
  if (reg.includes("SOUTH") || reg.includes("NAM")) return "SOUTH";
  return "NATIONWIDE";
}

export function getRitualOriginFilterLabel(origin: RitualOriginFilter): string {
  const labels: Record<RitualOriginFilter, string> = {
    all: "Tất cả nguồn",
    group: "Nhóm biên soạn",
    external: "Theo nguồn ngoài",
  };
  return labels[origin] || "Tất cả nguồn";
}

export function getRitualChecklistFilterLabel(
  checklist: RitualChecklistFilter,
): string {
  const labels: Record<RitualChecklistFilter, string> = {
    all: "Tất cả checklist",
    ready: "Đủ checklist",
    missing: "Thiếu checklist",
  };
  return labels[checklist] || "Tất cả checklist";
}

export function countRitualOrigins(rows: RitualAdminRow[]): {
  all: number;
  group: number;
  external: number;
} {
  let group = 0;
  for (const row of rows) {
    if (isGroupAuthoredRitualRow(row)) {
      group += 1;
    }
  }
  const all = rows.length;
  return { all, group, external: all - group };
}

export function filterRitualRows<T extends RitualAdminRow>(
  rows: T[],
  options: {
    origin: RitualOriginFilter;
    checklist: RitualChecklistFilter;
    region: RitualRegionFilter;
  },
): T[] {
  return rows.filter((row) => {
    if (options.origin !== "all") {
      const group = isGroupAuthoredRitualRow(row);
      if (options.origin === "group" && !group) return false;
      if (options.origin === "external" && group) return false;
    }
    if (options.checklist !== "all") {
      const count = countUsableRitualChecklists(row.checklists);
      if (options.checklist === "ready" && count <= 0) return false;
      if (options.checklist === "missing" && count > 0) return false;
    }
    if (options.region !== "all") {
      if (normalizeRitualRegion(row.region) !== options.region) {
        return false;
      }
    }
    return true;
  });
}

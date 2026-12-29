export type PrayerLanguageFilter = "all" | "quoc-ngu" | "han-nom";

export type PrayerLinkFilter = "all" | "linked" | "unlinked";

export type PrayerRegionFilter =
  | "all"
  | "NORTH"
  | "CENTRAL"
  | "SOUTH"
  | "NATIONWIDE";

export type PrayerAdminRow = {
  title?: unknown;
  language_style?: unknown;
  ritual_id?: unknown;
  region?: unknown;
  source?: unknown;
  editorial_metadata?: unknown;
};

const BARE_HAN_NOM_CODES = new Set([
  "NOM",
  "HAN_NOM",
  "HÁN NÔM",
  "CLASSICAL",
  "CHU_NOM",
  "CHỮ NÔM",
]);

const BARE_QUOC_NGU_CODES = new Set([
  "MODERN",
  "QUOC_NGU",
  "VIETNAMESE",
  "STANDARD",
]);

export function classifyPrayerLanguage(style: unknown): {
  group: Exclude<PrayerLanguageFilter, "all">;
  label: string;
} {
  const trimmed = String(style || "").trim();
  if (!trimmed) {
    return { group: "quoc-ngu", label: "Quốc ngữ chuẩn" };
  }
  const upper = trimmed.toUpperCase();
  const lower = trimmed.toLocaleLowerCase("vi");

  if (BARE_HAN_NOM_CODES.has(upper)) {
    return { group: "han-nom", label: "Hán Nôm" };
  }
  if (lower.includes("nôm") || lower.includes("hán")) {
    return { group: "han-nom", label: trimmed };
  }
  if (BARE_QUOC_NGU_CODES.has(upper)) {
    return { group: "quoc-ngu", label: "Quốc ngữ chuẩn" };
  }
  return { group: "quoc-ngu", label: trimmed };
}

export function extractPrayerLocator(row: PrayerAdminRow): string {
  const meta =
    row.editorial_metadata &&
    typeof row.editorial_metadata === "object" &&
    !Array.isArray(row.editorial_metadata)
      ? (row.editorial_metadata as Record<string, unknown>)
      : null;
  if (!meta) return "";

  const provenance =
    meta.provenance &&
    typeof meta.provenance === "object" &&
    !Array.isArray(meta.provenance)
      ? (meta.provenance as Record<string, unknown>)
      : null;

  for (const candidate of [
    meta.sourceLocator,
    meta.source_locator,
    provenance?.sourceLocator,
    provenance?.source_locator,
  ]) {
    if (typeof candidate === "string" && candidate.trim().length > 0) {
      return candidate.trim();
    }
  }
  return "";
}

export function hasLinkedRitual(row: PrayerAdminRow): boolean {
  return typeof row.ritual_id === "string" && row.ritual_id.trim().length > 0;
}

export function normalizePrayerRegion(
  region: unknown,
): Exclude<PrayerRegionFilter, "all"> {
  const reg = String(region || "").toUpperCase();
  if (reg.includes("NORTH") || reg.includes("BẮC")) return "NORTH";
  if (reg.includes("CENTRAL") || reg.includes("TRUNG")) return "CENTRAL";
  if (reg.includes("SOUTH") || reg.includes("NAM")) return "SOUTH";
  return "NATIONWIDE";
}

export function getPrayerLanguageFilterLabel(
  lang: PrayerLanguageFilter,
): string {
  const labels: Record<PrayerLanguageFilter, string> = {
    all: "Tất cả văn tự",
    "quoc-ngu": "Quốc ngữ",
    "han-nom": "Hán Nôm",
  };
  return labels[lang] || "Tất cả văn tự";
}

export function getPrayerLinkFilterLabel(link: PrayerLinkFilter): string {
  const labels: Record<PrayerLinkFilter, string> = {
    all: "Tất cả liên kết",
    linked: "Đã gắn nghi lễ",
    unlinked: "Chưa gắn nghi lễ",
  };
  return labels[link] || "Tất cả liên kết";
}

export function countPrayerLanguages(rows: PrayerAdminRow[]): {
  all: number;
  quocNgu: number;
  hanNom: number;
} {
  let hanNom = 0;
  for (const row of rows) {
    if (classifyPrayerLanguage(row.language_style).group === "han-nom") {
      hanNom += 1;
    }
  }
  const all = rows.length;
  return { all, quocNgu: all - hanNom, hanNom };
}

export function filterPrayerRows<T extends PrayerAdminRow>(
  rows: T[],
  options: {
    language: PrayerLanguageFilter;
    link: PrayerLinkFilter;
    region: PrayerRegionFilter;
  },
): T[] {
  return rows.filter((row) => {
    if (options.language !== "all") {
      if (classifyPrayerLanguage(row.language_style).group !== options.language) {
        return false;
      }
    }
    if (options.link !== "all") {
      const linked = hasLinkedRitual(row);
      if (options.link === "linked" && !linked) return false;
      if (options.link === "unlinked" && linked) return false;
    }
    if (options.region !== "all") {
      if (normalizePrayerRegion(row.region) !== options.region) {
        return false;
      }
    }
    return true;
  });
}

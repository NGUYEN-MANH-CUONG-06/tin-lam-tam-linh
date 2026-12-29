export type XamCatalogFilter = "all" | "original" | "traditional";

export type XamFortuneTier = "all" | "positive" | "balanced" | "caution";

export type XamSortMode = "default" | "stick";

export type XamAdminRow = {
  stick_number?: unknown;
  name?: unknown;
  xam_type?: unknown;
  category?: unknown;
  fortune_level?: unknown;
  region?: unknown;
  source?: unknown;
  editorial_metadata?: unknown;
};

export type XamFortuneClassification = {
  tier: Exclude<XamFortuneTier, "all">;
  className: "fortune-top" | "fortune-mid" | "fortune-low";
  label: string;
};

const REGION_PREFIXES: Array<[RegExp, string]> = [
  [/^NORTH\s*:\s*/i, "Miền Bắc · "],
  [/^CENTRAL\s*:\s*/i, "Miền Trung · "],
  [/^SOUTH\s*:\s*/i, "Miền Nam · "],
  [/^NATIONWIDE\s*:\s*/i, "Toàn quốc · "],
];

export function isOriginalXamRow(row: XamAdminRow): boolean {
  const metadata =
    row.editorial_metadata && typeof row.editorial_metadata === "object"
      ? (row.editorial_metadata as Record<string, unknown>)
      : null;
  if (metadata?.systemId === "TLTL_ORIGINAL_100_V1") {
    return true;
  }
  return String(row.xam_type || "")
    .trim()
    .toUpperCase()
    .startsWith("TLTL_ORIGINAL_100_V1");
}

export function formatXamCollectionLabel(
  xamType: unknown,
  row?: XamAdminRow,
): string {
  if (isOriginalXamRow(row || { xam_type: xamType })) {
    const raw = String(xamType || "").trim();
    const colonIdx = raw.indexOf(":");
    if (colonIdx >= 0) {
      const versionRaw = raw.slice(colonIdx + 1).trim();
      const version = versionRaw.replace(/-draft$/i, "").trim();
      if (version) {
        const normalizedVersion = version.toLowerCase().startsWith("v")
          ? version
          : `v${version}`;
        return `Nguyên tác TLTL (${normalizedVersion})`;
      }
    }
    return "Nguyên tác TLTL";
  }

  let text = String(xamType || "").trim();
  if (!text) return "Kho truyền thống";

  for (const [pattern, replacement] of REGION_PREFIXES) {
    if (pattern.test(text)) {
      text = text.replace(pattern, replacement);
      break;
    }
  }

  return text
    .replace(/\s*:\s*/g, " · ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export function formatXamCategoryLabel(
  category: unknown,
  collectionLabel: string,
  row?: XamAdminRow,
): string {
  const clean = String(category || "").trim();
  if (!clean) return "";
  if (
    isOriginalXamRow(row || { category }) &&
    clean.toUpperCase() === "TLTL_ORIGINAL_100_V1"
  ) {
    return "";
  }
  const cleanLower = clean.toLocaleLowerCase("vi");
  const collectionLower = collectionLabel.toLocaleLowerCase("vi");
  if (
    cleanLower === collectionLower ||
    collectionLower.endsWith(`· ${cleanLower}`)
  ) {
    return "";
  }
  return clean;
}

export function formatXamStickLabel(stickNumber: unknown): string {
  const num = Number(stickNumber);
  if (
    stickNumber === null ||
    stickNumber === undefined ||
    stickNumber === "" ||
    !Number.isFinite(num) ||
    num <= 0
  ) {
    return "Thẻ #—";
  }
  const intVal = Math.trunc(num);
  return intVal < 100
    ? `Thẻ #${String(intVal).padStart(2, "0")}`
    : `Thẻ #${String(intVal)}`;
}

export function classifyXamFortune(level: unknown): XamFortuneClassification {
  const label = String(level || "").trim();
  const normalized = label.toLocaleLowerCase("vi");
  if (
    normalized.includes("hung") ||
    normalized.includes("hạ") ||
    normalized.includes("cẩn trọng") ||
    normalized.includes("bất lợi")
  ) {
    return { tier: "caution", className: "fortune-low", label };
  }
  if (
    normalized.includes("thượng") ||
    normalized.includes("đại cát") ||
    normalized.includes("thuận") ||
    normalized.includes("cát")
  ) {
    return { tier: "positive", className: "fortune-top", label };
  }
  return { tier: "balanced", className: "fortune-mid", label };
}

export function getXamCatalogFilterLabel(filter: XamCatalogFilter): string {
  const labels: Record<XamCatalogFilter, string> = {
    all: "Tất cả bộ thẻ",
    original: "Nguyên tác TLTL",
    traditional: "Kho truyền thống",
  };
  return labels[filter] || "Tất cả bộ thẻ";
}

export function getXamFortuneTierLabel(tier: XamFortuneTier): string {
  const labels: Record<XamFortuneTier, string> = {
    all: "Tất cả điềm",
    positive: "Cát / Thuận",
    balanced: "Bình / Trung",
    caution: "Hung / Hạ / Cẩn trọng",
  };
  return labels[tier] || "Tất cả điềm";
}

export function countXamCatalogGroups(rows: XamAdminRow[]): {
  all: number;
  original: number;
  traditional: number;
} {
  let original = 0;
  for (const row of rows) {
    if (isOriginalXamRow(row)) {
      original += 1;
    }
  }
  const all = rows.length;
  return { all, original, traditional: all - original };
}

export function filterAndSortXamRows<T extends XamAdminRow>(
  rows: T[],
  options: {
    catalog: XamCatalogFilter;
    fortune: XamFortuneTier;
    sortMode: XamSortMode;
  },
): T[] {
  const filtered = rows.filter((row) => {
    if (options.catalog !== "all") {
      const original = isOriginalXamRow(row);
      if (options.catalog === "original" && !original) return false;
      if (options.catalog === "traditional" && original) return false;
    }
    if (options.fortune !== "all") {
      if (classifyXamFortune(row.fortune_level).tier !== options.fortune) {
        return false;
      }
    }
    return true;
  });

  if (options.sortMode !== "stick") {
    return filtered;
  }

  return [...filtered].sort((a, b) => {
    const aRaw = Number(a.stick_number);
    const bRaw = Number(b.stick_number);
    const aStick =
      a.stick_number !== null &&
      a.stick_number !== undefined &&
      a.stick_number !== "" &&
      Number.isFinite(aRaw) &&
      aRaw > 0
        ? Math.trunc(aRaw)
        : 9999;
    const bStick =
      b.stick_number !== null &&
      b.stick_number !== undefined &&
      b.stick_number !== "" &&
      Number.isFinite(bRaw) &&
      bRaw > 0
        ? Math.trunc(bRaw)
        : 9999;
    if (aStick !== bStick) return aStick - bStick;

    const aCol = formatXamCollectionLabel(a.xam_type, a);
    const bCol = formatXamCollectionLabel(b.xam_type, b);
    const colDiff = aCol.localeCompare(bCol, "vi");
    if (colDiff !== 0) return colDiff;

    return String(a.name || "").localeCompare(String(b.name || ""), "vi");
  });
}

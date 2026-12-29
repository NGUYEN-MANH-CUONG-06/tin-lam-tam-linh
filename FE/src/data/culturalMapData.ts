export interface MapHeritageSiteLike {
  name: string;
  category: string;
  spiritual_relevance: string;
  region: string;
  province_legacy: string;
  province_current: string;
}

export function normalizeMapSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

export function cleanSpiritualRelevance(
  category: string,
  spiritual: string,
): string {
  if (!spiritual) return category;
  const catLower = category.toLowerCase().trim();
  const parts = spiritual
    .split("/")
    .map((segment) => segment.trim())
    .filter(Boolean);
  const uniqueParts = parts.filter(
    (part) =>
      !catLower.includes(part.toLowerCase()) &&
      !part.toLowerCase().includes(catLower),
  );
  if (uniqueParts.length === 0) {
    return `${category} · Di sản tâm linh`;
  }
  return `${category} · ${uniqueParts.join(" · ")}`;
}

export function groupHeritageByMapProvince<
  T extends { province_legacy: string },
>(
  sites: ReadonlyArray<T>,
  resolveProvince: (legacy: string) => string | undefined,
): Record<string, T[]> {
  const groups: Record<string, T[]> = {};
  for (const site of sites) {
    const key = resolveProvince(site.province_legacy) || site.province_legacy;
    (groups[key] ??= []).push(site);
  }
  return groups;
}

export function countHeritageByRegion<T extends { region: string }>(
  sites: ReadonlyArray<T>,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const site of sites) {
    counts[site.region] = (counts[site.region] ?? 0) + 1;
  }
  return counts;
}

export function filterMapHeritageSites<T extends MapHeritageSiteLike>(
  sites: ReadonlyArray<T>,
  options: {
    regionTitle: string;
    selectedMapProvince: string | null;
    searchQuery: string;
    resolveProvince: (legacy: string) => string | undefined;
  },
): T[] {
  const normalizedQuery = normalizeMapSearchText(options.searchQuery);
  return sites
    .filter((site) => {
      if (site.region !== options.regionTitle) return false;
      if (options.selectedMapProvince) {
        const mappedName =
          options.resolveProvince(site.province_legacy) || site.province_legacy;
        if (mappedName !== options.selectedMapProvince) return false;
      }
      if (!normalizedQuery) return true;
      const haystack = normalizeMapSearchText(
        [
          site.name,
          site.province_legacy,
          site.province_current,
          site.category,
          site.spiritual_relevance,
        ].join(" "),
      );
      return haystack.includes(normalizedQuery);
    })
    .sort(
      (left, right) =>
        left.province_legacy.localeCompare(right.province_legacy, "vi") ||
        left.name.localeCompare(right.name, "vi"),
    );
}

export function formatHeritageSourceHost(url?: string): string {
  if (!url || typeof url !== "string") return "";
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "https:") return "";
    return parsed.hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

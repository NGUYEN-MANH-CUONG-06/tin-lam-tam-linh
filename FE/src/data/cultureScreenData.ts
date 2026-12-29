export interface CultureRegionFilter {
  key: string;
  label: string;
}

export interface SearchableCultureArticle {
  title: string;
  subtitle: string;
  excerpt: string;
  region: string;
  category: string;
}

export const CULTURE_REGION_FILTERS: ReadonlyArray<CultureRegionFilter> = [
  { key: "all", label: "Tất cả" },
  { key: "Bắc Bộ", label: "Bắc Bộ" },
  { key: "Trung Bộ", label: "Trung Bộ" },
  { key: "Nam Bộ", label: "Nam Bộ" },
  { key: "Toàn quốc", label: "Toàn quốc" },
];

export function normalizeCultureSearchText(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

function matchesSearchQuery(
  article: SearchableCultureArticle,
  normalizedQuery: string,
): boolean {
  if (!normalizedQuery) return true;
  const searchable = normalizeCultureSearchText(
    [
      article.title,
      article.subtitle,
      article.excerpt,
      article.region,
      article.category,
    ].join(" "),
  );
  return searchable.includes(normalizedQuery);
}

export function filterCultureArticles<T extends SearchableCultureArticle>(
  articles: ReadonlyArray<T>,
  options: { region: string; category: string; searchQuery: string },
): T[] {
  const normalizedQuery = normalizeCultureSearchText(options.searchQuery);
  return articles.filter((article) => {
    const matchesRegion =
      options.region === "all" || article.region === options.region;
    const matchesCategory =
      options.category === "all" || article.category === options.category;
    return (
      matchesRegion &&
      matchesCategory &&
      matchesSearchQuery(article, normalizedQuery)
    );
  });
}

export function countArticlesByRegion<T extends SearchableCultureArticle>(
  articles: ReadonlyArray<T>,
  options: { category: string; searchQuery: string },
): Record<string, number> {
  const normalizedQuery = normalizeCultureSearchText(options.searchQuery);
  const counts: Record<string, number> = { all: 0 };
  for (const region of CULTURE_REGION_FILTERS) {
    counts[region.key] = 0;
  }
  for (const article of articles) {
    const matchesCategory =
      options.category === "all" || article.category === options.category;
    if (!matchesCategory || !matchesSearchQuery(article, normalizedQuery)) {
      continue;
    }
    counts.all += 1;
    if (article.region) {
      counts[article.region] = (counts[article.region] ?? 0) + 1;
    }
  }
  return counts;
}

export function countArticlesByCategory<T extends SearchableCultureArticle>(
  articles: ReadonlyArray<T>,
  options: { region: string; searchQuery: string },
): Record<string, number> {
  const normalizedQuery = normalizeCultureSearchText(options.searchQuery);
  const counts: Record<string, number> = { all: 0 };
  for (const article of articles) {
    const matchesRegion =
      options.region === "all" || article.region === options.region;
    if (!matchesRegion || !matchesSearchQuery(article, normalizedQuery)) {
      continue;
    }
    counts.all += 1;
    if (article.category) {
      counts[article.category] = (counts[article.category] ?? 0) + 1;
    }
  }
  return counts;
}

export function formatCultureCatalogCountLabel(
  catalogCount: number,
  hasFeaturedSeparated: boolean,
): string {
  if (hasFeaturedSeparated) {
    return `${catalogCount} bài viết khác (cùng 1 chuyên đề nổi bật phía trên)`;
  }
  return `${catalogCount} bài viết`;
}

import React, { useEffect, useMemo, useState } from "react";
import "../styles/CultureScreen.css";
import {
  ArrowRight,
  BookOpen,
  Clock,
  Compass,
  Map,
  Quote,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Tag,
  X,
} from "lucide-react";
import { loadCultureArticles } from "../data/contentService";
import { canShowArticleImage, toCultureArticle } from "../data/cultureAdapter";
import { UnverifiedImage } from "../components/UnverifiedImage";
import {
  CULTURE_REGION_FILTERS,
  countArticlesByCategory,
  countArticlesByRegion,
  filterCultureArticles,
  formatCultureCatalogCountLabel,
} from "../data/cultureScreenData";

interface CultureScreenProps {
  onSelectArticle: (id: string) => void;
  onGoToHome: () => void;
  onGoToCultureMap?: () => void;
}

export const CultureScreen: React.FC<CultureScreenProps> = ({
  onSelectArticle,
  onGoToHome,
  onGoToCultureMap,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedRegion, setSelectedRegion] = useState<string>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [visibleCount, setVisibleCount] = useState(6);
  const [articles, setArticles] = useState<
    ReturnType<typeof toCultureArticle>[]
  >([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    setIsLoading(true);
    setLoadError("");
    setArticles([]);

    void loadCultureArticles()
      .then((remote) => {
        if (!active) return;

        setArticles(
          remote
            .filter((item) => item.verified === true)
            .map(toCultureArticle),
        );
      })
      .catch(() => {
        if (!active) return;

        setLoadError(
          "Không thể tải bài viết. Bạn hãy kiểm tra kết nối mạng rồi thử lại.",
        );
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [loadAttempt]);

  const categories = useMemo(
    () => [
      { key: "all", label: "Tất cả" },
      ...Array.from(
        new Set(
          articles
            .map((article) => article.category)
            .filter(
              (value): value is string =>
                typeof value === "string" && value.trim().length > 0,
            ),
        ),
      )
        .sort((left, right) => left.localeCompare(right, "vi"))
        .map((category) => ({ key: category, label: category })),
    ],
    [articles],
  );

  const regionCounts = useMemo(
    () =>
      countArticlesByRegion(articles, {
        category: selectedCategory,
        searchQuery,
      }),
    [articles, selectedCategory, searchQuery],
  );

  const categoryCounts = useMemo(
    () =>
      countArticlesByCategory(articles, {
        region: selectedRegion,
        searchQuery,
      }),
    [articles, selectedRegion, searchQuery],
  );

  const filteredArticles = useMemo(
    () =>
      filterCultureArticles(articles, {
        region: selectedRegion,
        category: selectedCategory,
        searchQuery,
      }),
    [articles, selectedRegion, selectedCategory, searchQuery],
  );

  const featuredArticle = useMemo(() => {
    if (articles.length === 0) return null;
    return (
      articles.find((a) => Boolean(a.image) && canShowArticleImage(a)) ||
      articles[0]
    );
  }, [articles]);

  const isDefaultView =
    selectedRegion === "all" &&
    selectedCategory === "all" &&
    !searchQuery.trim();

  const hasFeaturedSeparated = Boolean(
    isDefaultView &&
      featuredArticle &&
      canShowArticleImage(featuredArticle) &&
      filteredArticles.length > 1,
  );

  const catalogArticles = useMemo(() => {
    if (hasFeaturedSeparated && featuredArticle) {
      return filteredArticles.filter(
        (article) => article.id !== featuredArticle.id,
      );
    }
    return filteredArticles;
  }, [hasFeaturedSeparated, featuredArticle, filteredArticles]);

  const visibleArticles = catalogArticles.slice(0, visibleCount);
  const hasMoreArticles = visibleArticles.length < catalogArticles.length;
  const hasActiveFilters = Boolean(
    selectedRegion !== "all" ||
      selectedCategory !== "all" ||
      searchQuery.trim(),
  );

  const handleResetFilters = () => {
    setSearchQuery("");
    setSelectedRegion("all");
    setSelectedCategory("all");
    setVisibleCount(6);
  };

  const handleArticleLinkClick = (
    event: React.MouseEvent<HTMLAnchorElement>,
    articleId: string,
  ) => {
    if (
      event.button !== 0 ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }

    event.preventDefault();
    onSelectArticle(articleId);
  };

  return (
    <div className="screen-shell">
      <main className="page-container max-w-7xl py-5 sm:py-6 space-y-6">
        {/* Breadcrumb & Real Library Pill */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-muted">
          <nav aria-label="Đường dẫn" className="flex items-center gap-2">
            <button
              type="button"
              onClick={onGoToHome}
              className="hover:text-accent cursor-pointer transition-colors"
            >
              Trang chủ
            </button>
            <span aria-hidden="true">/</span>
            <span className="text-accent font-semibold">Khám phá văn hóa</span>
          </nav>

          <div className="inline-flex items-center gap-2 self-start sm:self-auto rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink tabular-nums">
            <span
              className="w-1.5 h-1.5 rounded-full bg-accent"
              aria-hidden="true"
            />
            <span>
              {isLoading
                ? "Đang tải thư viện…"
                : loadError
                  ? "Chưa tải được dữ liệu"
                  : `${articles.length} bài khảo chứng`}
            </span>
          </div>
        </div>

        {/* Editorial Masthead Opening */}
        <section className="culture-masthead">
          {/* Left Column: Top-aligned Title, Search & Filters, Real Stats / Map Shortcut */}
          <div className="flex flex-col gap-4">
            <div className="space-y-2">
              <h1
                tabIndex={-1}
                className="culture-page-title font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink leading-tight"
              >
                Khám phá văn hóa Việt
              </h1>
              <p className="text-sm sm:text-base text-muted leading-relaxed max-w-2xl">
                Nơi lưu giữ và soi chiếu những giá trị truyền thống, phong tục
                tập quán cùng nếp sống của người Việt qua lăng kính đương đại
                chừng mực.
              </p>
            </div>

            {/* Search & Filter Toolbar integrated into left masthead */}
            <section
              aria-label="Tìm kiếm và lọc bài viết"
              className="culture-panel culture-panel--compact space-y-3.5"
            >
              <div className="relative">
                <Search
                  className="w-4 h-4 text-muted absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Tìm kiếm bài viết văn hóa"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setVisibleCount(6);
                  }}
                  placeholder="Tìm bài viết, phong tục, lễ hội dân gian…"
                  className="culture-search-input"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Xóa từ khóa tìm kiếm"
                    onClick={() => {
                      setSearchQuery("");
                      setVisibleCount(6);
                    }}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted hover:bg-surface-soft hover:text-ink cursor-pointer transition-colors absolute right-2.5 top-1/2 -translate-y-1/2"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Region Filters */}
              <div className="flex flex-col sm:flex-row sm:items-start gap-2 pt-3 border-t border-line/60">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-accent sm:min-w-[92px] sm:pt-2 shrink-0">
                  <Compass className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Vùng miền</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {CULTURE_REGION_FILTERS.map((region) => {
                    const isActive = selectedRegion === region.key;
                    const count = regionCounts[region.key] ?? 0;
                    return (
                      <button
                        key={region.key}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => {
                          setSelectedRegion(region.key);
                          setVisibleCount(6);
                        }}
                        className={`culture-filter-chip min-h-9 px-3 text-xs ${
                          isActive ? "culture-filter-chip--active" : ""
                        }`}
                      >
                        <span>{region.label}</span>
                        {!isLoading && (
                          <span className="culture-filter-count">({count})</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Category Filters */}
              <div className="flex flex-col sm:flex-row sm:items-start gap-2 pt-3 border-t border-line/60">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-accent sm:min-w-[92px] sm:pt-2 shrink-0">
                  <Tag className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Chủ đề</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {categories.map((category) => {
                    const isActive = selectedCategory === category.key;
                    const count = categoryCounts[category.key] ?? 0;
                    return (
                      <button
                        key={category.key}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => {
                          setSelectedCategory(category.key);
                          setVisibleCount(6);
                        }}
                        className={`culture-filter-chip min-h-9 px-3 text-xs ${
                          isActive ? "culture-filter-chip--active" : ""
                        }`}
                      >
                        <span>{category.label}</span>
                        {!isLoading && (
                          <span className="culture-filter-count">({count})</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Filter Status Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-line/60 text-xs text-muted">
                <span role="status" aria-live="polite" aria-atomic="true">
                  {isLoading ? (
                    "Đang tải danh sách bài viết…"
                  ) : (
                    <>
                      Tìm thấy{" "}
                      <strong className="text-ink tabular-nums">
                        {filteredArticles.length}
                      </strong>{" "}
                      bài viết văn hóa
                    </>
                  )}
                </span>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="tltl-btn-ghost h-auto min-h-0 px-0 py-1 text-xs font-semibold text-accent"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Đặt lại bộ lọc</span>
                  </button>
                )}
              </div>
            </section>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {onGoToCultureMap ? (
                <button
                  type="button"
                  onClick={onGoToCultureMap}
                  className="culture-stat-card culture-stat-card--interactive group"
                >
                  <span
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent"
                    aria-hidden="true"
                  >
                    <Map className="w-4 h-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-ink truncate">
                      Bản đồ di sản ba miền
                    </span>
                    <span className="block text-xs text-muted truncate">
                      Khám phá theo vùng miền
                    </span>
                  </span>
                  <ArrowRight
                    className="w-4 h-4 text-accent shrink-0 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </button>
              ) : (
                <div className="culture-stat-card">
                  <span
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent"
                    aria-hidden="true"
                  >
                    <Compass className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-ink truncate">
                      Hòa sắc ba miền
                    </div>
                    <div className="text-xs text-muted truncate">
                      Bắc · Trung · Nam
                    </div>
                  </div>
                </div>
              )}

              <div className="culture-stat-card">
                <span
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent"
                  aria-hidden="true"
                >
                  <ShieldCheck className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-ink truncate tabular-nums">
                    {isLoading
                      ? "Đang tải tư liệu…"
                      : `${articles.length} tư liệu khảo chứng`}
                  </div>
                  <div className="text-xs text-muted truncate">
                    Nguồn gốc & bản quyền minh bạch
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Skeleton -> Featured Story Link -> Fallback Note */}
          <div className="flex flex-col">
            {isLoading ? (
              <div
                className="culture-panel space-y-3.5"
                role="status"
                aria-label="Đang tải chuyên đề nổi bật"
              >
                <div className="culture-skeleton aspect-16/9 w-full" />
                <div className="culture-skeleton h-4 w-36" />
                <div className="culture-skeleton h-6 w-4/5" />
                <div className="culture-skeleton h-4 w-full" />
              </div>
            ) : featuredArticle && canShowArticleImage(featuredArticle) ? (
              <a
                href={`/culture-detail?articleId=${encodeURIComponent(featuredArticle.id)}`}
                onClick={(event) =>
                  handleArticleLinkClick(event, featuredArticle.id)
                }
                className="culture-featured-card h-auto group"
              >
                <div className="space-y-3">
                  <div className="relative overflow-hidden rounded-xl bg-surface-soft aspect-16/9">
                    <UnverifiedImage
                      src={featuredArticle.image}
                      approvedByContent={canShowArticleImage(featuredArticle)}
                      alt={featuredArticle.caption || featuredArticle.title}
                      className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                    />
                    <span className="culture-featured-badge">
                      <Sparkles className="w-3 h-3" aria-hidden="true" />
                      <span>Chuyên đề nổi bật</span>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                    <span className="inline-flex items-center gap-1">
                      <Clock
                        className="w-3.5 h-3.5 text-accent"
                        aria-hidden="true"
                      />
                      <span>{featuredArticle.readingTime}</span>
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-accent">
                      {featuredArticle.region}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{featuredArticle.category}</span>
                  </div>

                  <h2 className="font-display text-lg sm:text-xl font-semibold text-ink leading-snug line-clamp-2 group-hover:text-accent transition-colors">
                    {featuredArticle.title}
                  </h2>

                  <p className="text-sm text-muted line-clamp-2 leading-relaxed">
                    {featuredArticle.excerpt}
                  </p>
                </div>

                <div className="pt-3 mt-3 border-t border-line flex items-center justify-between text-xs font-semibold text-accent">
                  <span>Đọc chuyên đề</span>
                  <ArrowRight
                    className="w-4 h-4 transition-transform group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </div>
              </a>
            ) : (
              <div className="culture-panel min-h-[260px] flex flex-col justify-between gap-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-soft px-3 py-1 text-xs font-medium text-accent">
                    Lời ngỏ di sản
                  </span>
                  <Quote
                    className="w-6 h-6 text-accent/35"
                    aria-hidden="true"
                  />
                </div>
                <div className="space-y-2.5">
                  <p className="font-display text-lg text-ink font-medium italic leading-relaxed">
                    “Giữ lấy nếp xưa trong nhịp sống nay. Mỗi phong tục, tập
                    quán là một mạch nguồn nối dài cội rễ dân tộc.”
                  </p>
                  <p className="text-xs text-muted leading-relaxed">
                    Mời bạn cùng lật mở từng trang tư liệu về đời sống văn hóa
                    Việt qua năm tháng.
                  </p>
                </div>
                <div className="flex items-center gap-2 pt-3 border-t border-line/70 text-xs text-muted">
                  <BookOpen
                    className="w-3.5 h-3.5 text-accent"
                    aria-hidden="true"
                  />
                  <span>Tin Lắm Tâm Linh · Chiêm nghiệm văn hóa</span>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Catalog Heading */}
        {!isLoading && filteredArticles.length > 0 && (
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2.5 border-b border-line">
            <h2 className="font-display text-xl font-semibold text-ink">
              {isDefaultView ? "Thư viện bài viết" : "Kết quả tìm kiếm"}
            </h2>
            <span className="text-xs text-muted tabular-nums">
              {formatCultureCatalogCountLabel(
                catalogArticles.length,
                hasFeaturedSeparated,
              )}
            </span>
          </div>
        )}

        {/* Loading Skeleton Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="culture-panel space-y-3">
                <div className="culture-skeleton aspect-16/10 w-full" />
                <div className="culture-skeleton h-4 w-28" />
                <div className="culture-skeleton h-5 w-4/5" />
                <div className="culture-skeleton h-4 w-full" />
              </div>
            ))}
          </div>
        ) : filteredArticles.length === 0 ? (
          <section className="culture-panel mx-auto max-w-lg text-center space-y-4 py-10">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-accent/10 text-accent">
              <BookOpen className="w-6 h-6" aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-xl font-semibold text-ink">
                {loadError
                  ? "Chưa tải được bài viết"
                  : articles.length === 0
                    ? "Thư viện đang được hoàn thiện"
                    : "Không tìm thấy bài viết phù hợp"}
              </h2>
              <p
                role={loadError ? "alert" : "status"}
                className="text-sm text-muted leading-relaxed"
              >
                {loadError
                  ? loadError
                  : articles.length === 0
                    ? "Kho bài viết đang được nghiên cứu và chọn lọc tư liệu. Mời bạn quay lại sau ít lâu."
                    : "Không có bài viết khớp với lựa chọn hiện tại. Bạn hãy thử từ khóa khác hoặc đặt lại bộ lọc."}
              </p>
            </div>
            {loadError ? (
              <button
                type="button"
                onClick={() => setLoadAttempt((value) => value + 1)}
                className="tltl-btn-primary min-h-11 px-6"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Tải lại bài viết</span>
              </button>
            ) : hasActiveFilters ? (
              <button
                type="button"
                onClick={handleResetFilters}
                className="tltl-btn-primary min-h-11 px-6"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Đặt lại tất cả bộ lọc</span>
              </button>
            ) : null}
          </section>
        ) : (
          <div className="space-y-6">
            <div
              id="culture-article-list"
              className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3"
            >
              {visibleArticles.map((article) => (
                <a
                  key={article.id}
                  href={`/culture-detail?articleId=${encodeURIComponent(article.id)}`}
                  onClick={(event) => handleArticleLinkClick(event, article.id)}
                  className="culture-article-card group"
                >
                  <div>
                    <div className="relative overflow-hidden rounded-xl bg-surface-soft aspect-16/10 mb-3.5">
                      {canShowArticleImage(article) ? (
                        <UnverifiedImage
                          src={article.image}
                          approvedByContent={canShowArticleImage(article)}
                          alt={article.caption || article.title}
                          className="h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                        />
                      ) : (
                        <div className="flex h-full flex-col items-center justify-center px-5 text-center text-muted">
                          <BookOpen
                            className="w-7 h-7 text-accent/40 mb-1.5"
                            aria-hidden="true"
                          />
                          <span className="text-xs font-medium">
                            Tư liệu văn hóa dân gian
                          </span>
                        </div>
                      )}
                      <span className="absolute top-2.5 left-2.5 rounded-full border border-line bg-surface/90 backdrop-blur-md px-2.5 py-0.5 text-[11px] font-medium text-ink">
                        {article.region}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted mb-2">
                      <Clock
                        className="w-3.5 h-3.5 text-accent"
                        aria-hidden="true"
                      />
                      <span>{article.readingTime}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-accent">
                        {article.category}
                      </span>
                    </div>

                    <h3 className="font-display text-lg font-semibold leading-snug text-ink mb-2 min-h-[3.25rem] line-clamp-2 group-hover:text-accent transition-colors">
                      {article.title}
                    </h3>

                    <p className="line-clamp-2 text-sm leading-relaxed text-muted mb-4">
                      {article.excerpt}
                    </p>
                  </div>

                  <div className="pt-3.5 border-t border-line/80 flex items-center justify-between text-xs">
                    <span className="text-muted">{article.region}</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-accent">
                      <span>Đọc bài viết</span>
                      <ArrowRight
                        className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1"
                        aria-hidden="true"
                      />
                    </span>
                  </div>
                </a>
              ))}
            </div>

            {catalogArticles.length > 6 && (
              <div className="flex flex-col items-center gap-3">
                <p
                  role="status"
                  aria-live="polite"
                  aria-atomic="true"
                  className="text-xs sm:text-sm text-muted tabular-nums"
                >
                  {hasMoreArticles
                    ? `Đang hiển thị ${visibleArticles.length} / ${catalogArticles.length} bài viết`
                    : `Đã hiển thị toàn bộ ${catalogArticles.length} bài viết`}
                </p>

                {hasMoreArticles && (
                  <button
                    type="button"
                    aria-controls="culture-article-list"
                    onClick={() => setVisibleCount((count) => count + 6)}
                    className="tltl-btn-secondary min-h-11 px-6"
                  >
                    Xem thêm{" "}
                    {Math.min(6, catalogArticles.length - visibleArticles.length)}{" "}
                    bài viết
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Calm Editorial Principle Footer */}
        <footer className="rounded-2xl border border-line bg-surface/85 p-5 flex items-start gap-3.5 text-xs text-muted leading-relaxed">
          <ShieldCheck
            className="w-5 h-5 text-accent shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <p className="font-semibold text-ink text-sm">
              Nguyên tắc biên tập & bảo tồn tư liệu
            </p>
            <p className="max-w-3xl">
              Mỗi bài viết được chọn lọc dưới lăng kính văn hóa nhân văn, tôn
              trọng sự đa dạng phong tục ba miền và ghi rõ nguồn gốc, quyền sử
              dụng hình ảnh trước khi xuất bản.
            </p>
          </div>
        </footer>
      </main>
    </div>
  );
};

import React, { useEffect, useState, useMemo } from "react";
import {
  Search,
  BookOpen,
  ArrowRight,
  ShieldCheck,
  Flower2,
  Calendar,
  Compass,
  Bookmark,
  X,
  CheckCircle2,
  Home,
} from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { UnverifiedImage } from "../components/UnverifiedImage";
import { Card } from "@/src/components/ui/card";
import {
  adaptRemoteRitual,
  type RitualGuideItem,
} from "../data/ritualData";
import {
  buildRitualOccasionOptions,
  buildRitualRegionOptions,
  getRitualChecklistSummary,
  normalizeRitualSearch,
} from "../data/ritualGuideHelpers";
import { loadRituals } from "../data/contentService";
import {
  setReadingBookmark,
  useReadingBookmarks,
} from "../hooks/useReadingBookmarks";
import "../styles/RitualGuideScreen.css";

function RitualCardMedia({
  image,
  title,
  occasion,
  approvedByContent,
}: {
  image: string;
  title: string;
  occasion: string;
  approvedByContent: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [image]);

  if (!image || failed) {
    return (
      <div className="ritual-card-fallback-media" aria-hidden="true">
        <Flower2 className="h-6 w-6 opacity-80" />
        <span className="line-clamp-1 text-[11px] font-semibold tracking-wide">
          {occasion || "Nếp nhà Việt"}
        </span>
      </div>
    );
  }

  return (
    <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-surface-soft md:h-44 md:w-full md:rounded-none">
      <UnverifiedImage
        src={image}
        alt={title}
        loading="lazy"
        decoding="async"
        approvedByContent={approvedByContent}
        onLoadError={() => setFailed(true)}
        className="h-full w-full object-cover object-[center_35%] transition-transform duration-500 group-hover:scale-105"
      />
    </div>
  );
}

interface RitualGuideScreenProps {
  currentUserEmail?: string;
  onSelectRitual: (id: string) => void;
  onGoToCulture?: () => void;
  onGoToCalendar?: () => void;
  onGoToAncestorAltar?: () => void;
}

export const RitualGuideScreen: React.FC<RitualGuideScreenProps> = ({
  currentUserEmail,
  onSelectRitual,
  onGoToCulture,
  onGoToCalendar,
  onGoToAncestorAltar,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedOccasion, setSelectedOccasion] = useState<string>("all");
  const [selectedRegion, setSelectedRegion] = useState<string>("all");
  const [onlySaved, setOnlySaved] = useState(false);
  const [visibleCount, setVisibleCount] = useState(6);
  const [rituals, setRituals] = useState<RitualGuideItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [bookmarkError, setBookmarkError] = useState("");

  const savedReadings = useReadingBookmarks(currentUserEmail);
  const savedRitualIds = useMemo(() => {
    const ids = new Set<string>();
    for (const entry of savedReadings) {
      if (entry.kind === "ritual") ids.add(entry.id);
    }
    return ids;
  }, [savedReadings]);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setLoadError("");
    setRituals([]);

    void loadRituals()
      .then((remote) => {
        if (!active) return;
        setRituals(remote.map(adaptRemoteRitual));
      })
      .catch(() => {
        if (!active) return;
        setLoadError(
          "Không thể tải hướng dẫn nghi lễ. Bạn hãy kiểm tra kết nối rồi thử lại.",
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [loadAttempt]);

  const occasionOptions = useMemo(
    () => buildRitualOccasionOptions(rituals),
    [rituals],
  );
  const regionOptions = useMemo(
    () => buildRitualRegionOptions(rituals),
    [rituals],
  );

  const checklistSummaries = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getRitualChecklistSummary>>();
    for (const item of rituals) {
      map.set(item.id, getRitualChecklistSummary(item, currentUserEmail));
    }
    return map;
  }, [rituals, currentUserEmail]);

  const filteredItems = useMemo(() => {
    const query = normalizeRitualSearch(searchQuery);

    return rituals.filter((item) => {
      const matchesOccasion =
        selectedOccasion === "all" || item.occasion === selectedOccasion;
      const itemRegion =
        item.region === "all" ? "Thích ứng đa vùng" : item.region;
      const matchesRegion =
        selectedRegion === "all" || itemRegion === selectedRegion;
      const matchesSaved = !onlySaved || savedRitualIds.has(item.id);

      const searchableText = normalizeRitualSearch(
        [item.title, item.desc, item.occasion, itemRegion].join(" "),
      );

      return (
        matchesOccasion &&
        matchesRegion &&
        matchesSaved &&
        (!query || searchableText.includes(query))
      );
    });
  }, [
    rituals,
    searchQuery,
    selectedOccasion,
    selectedRegion,
    onlySaved,
    savedRitualIds,
  ]);

  const visibleItems = filteredItems.slice(0, visibleCount);
  const hasMoreItems = visibleItems.length < filteredItems.length;
  const hasActiveFilter =
    Boolean(searchQuery.trim()) ||
    selectedOccasion !== "all" ||
    selectedRegion !== "all" ||
    onlySaved;

  const handleResetFilters = () => {
    setSearchQuery("");
    setSelectedOccasion("all");
    setSelectedRegion("all");
    setOnlySaved(false);
    setVisibleCount(6);
  };

  const handleToggleBookmark = (item: RitualGuideItem) => {
    setBookmarkError("");
    const nextSaved = !savedRitualIds.has(item.id);
    const ok = setReadingBookmark(
      "ritual",
      item.id,
      nextSaved,
      currentUserEmail,
      item.title,
    );
    if (!ok) {
      setBookmarkError("Chưa cập nhật được dấu lưu hướng dẫn. Hãy thử lại.");
    }
  };

  return (
    <div className="screen-shell">
      <main className="page-container max-w-6xl">
        {/* Top Breadcrumb & Context Tag */}
        <div className="mb-3 flex flex-col justify-between gap-2 text-xs text-muted sm:flex-row sm:items-center">
          <nav aria-label="Điều hướng" className="flex items-center gap-2">
            {onGoToCulture ? (
              <button
                type="button"
                onClick={onGoToCulture}
                className="inline-flex min-h-9 cursor-pointer items-center rounded-sm hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                Khám phá
              </button>
            ) : (
              <span>Khám phá</span>
            )}
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-accent">Cẩm nang nghi lễ</span>
          </nav>

          <div className="flex items-center gap-1.5 text-xs font-semibold uppercase text-muted">
            <span className="inline-block h-2 w-2 rounded-full bg-action" />
            <span>Phong tục trong đời sống gia đình</span>
          </div>
        </div>

        {/* Compact 2-Column Editorial Masthead (keeps cards above the fold!) */}
        <header className="ritual-masthead">
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-accent">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span>Tìm hiểu & chuẩn bị</span>
            </div>

            <h1 className="page-title mb-2">Cẩm nang nghi lễ tại gia</h1>
            <p className="max-w-2xl text-sm leading-relaxed text-muted sm:text-base">
              Hướng dẫn ngắn gọn theo dịp và vùng miền. Tham khảo cách chuẩn bị
              chu đáo, rồi linh hoạt điều chỉnh theo nếp nhà và điều kiện thực
              tế.
            </p>
          </div>

          <aside className="ritual-masthead-note">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-accent/20 bg-accent-soft text-accent">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-accent">
                  Nguyên tắc tùy duyên & tâm thành
                </p>
                <p className="mt-1 text-xs leading-relaxed text-ink/85">
                  Phong tục khác nhau theo từng vùng và nếp nhà. Các mục dưới
                  đây là gợi ý tham khảo linh hoạt — tâm thành luôn quý hơn mâm
                  cao cỗ đầy.
                </p>
              </div>
            </div>

            <div className="ritual-masthead-links">
              {!loading && (
                <span className="mr-auto text-xs font-medium text-muted tabular-nums">
                  {rituals.length} hướng dẫn đã duyệt
                </span>
              )}
              {onGoToCalendar && (
                <button
                  type="button"
                  onClick={onGoToCalendar}
                  className="ritual-quick-link"
                >
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Lịch văn hóa</span>
                </button>
              )}
              {onGoToAncestorAltar && (
                <button
                  type="button"
                  onClick={onGoToAncestorAltar}
                  className="ritual-quick-link"
                >
                  <Home className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Gia tiên</span>
                </button>
              )}
            </div>
          </aside>
        </header>

        {/* Compact Search & Filter Toolbar */}
        <section
          aria-label="Tìm kiếm và lọc cẩm nang nghi lễ"
          className="ritual-toolbar"
        >
          <div className="ritual-search-row">
            <div className="ritual-search-wrap">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Tìm hướng dẫn nghi lễ"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setVisibleCount(6);
                }}
                placeholder="Tìm nghi lễ, ngày rằm, mùng một, giỗ, động thổ…"
                className="ritual-search-input"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Xóa từ khóa tìm kiếm"
                  onClick={() => {
                    setSearchQuery("");
                    setVisibleCount(6);
                  }}
                  className="ritual-search-clear"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <button
              type="button"
              aria-pressed={onlySaved}
              onClick={() => {
                setOnlySaved((prev) => !prev);
                setVisibleCount(6);
              }}
              className={`ritual-chip ${onlySaved ? "ritual-chip--active" : ""}`}
            >
              <Bookmark
                className={`h-3.5 w-3.5 ${onlySaved ? "fill-current" : ""}`}
                aria-hidden="true"
              />
              <span>Đã lưu</span>
              <span className="ritual-chip-count">{savedRitualIds.size}</span>
            </button>

            {hasActiveFilter && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="cursor-pointer px-2 text-xs font-semibold text-accent underline underline-offset-4"
              >
                Đặt lại lọc
              </button>
            )}
          </div>

          <div className="ritual-filter-row">
            <span className="ritual-filter-label">
              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Theo dịp:</span>
            </span>
            {occasionOptions.map((occ) => {
              const isActive = selectedOccasion === occ.key;
              return (
                <button
                  key={occ.key}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => {
                    setSelectedOccasion(occ.key);
                    setVisibleCount(6);
                  }}
                  className={`ritual-chip ${
                    isActive ? "ritual-chip--active" : ""
                  }`}
                >
                  <span>{occ.label}</span>
                  {!loading && (
                    <span className="ritual-chip-count">{occ.count}</span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="ritual-filter-row border-t border-line/70 pt-2">
            <span className="ritual-filter-label">
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Vùng miền:</span>
            </span>
            {regionOptions.map((reg) => {
              const isActive = selectedRegion === reg.key;
              return (
                <button
                  key={reg.key}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => {
                    setSelectedRegion(reg.key);
                    setVisibleCount(6);
                  }}
                  className={`ritual-chip ${
                    isActive ? "ritual-chip--active" : ""
                  }`}
                >
                  <span>{reg.label}</span>
                  {!loading && (
                    <span className="ritual-chip-count">{reg.count}</span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        {bookmarkError && (
          <p
            role="alert"
            className="mb-4 rounded-xl border border-danger/30 bg-danger-soft px-4 py-2.5 text-xs font-medium text-danger"
          >
            {bookmarkError}
          </p>
        )}

        {!loading && !loadError && (
          <p
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className="mb-4 text-sm text-muted"
          >
            Tìm thấy <strong>{filteredItems.length}</strong> hướng dẫn
            {onlySaved ? " đã lưu" : ""}
          </p>
        )}

        {/* Skeleton Loading Grid */}
        {loading ? (
          <div
            aria-busy="true"
            aria-label="Đang tải danh sách hướng dẫn nghi lễ"
            className="mb-12 grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6 lg:grid-cols-3"
          >
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <div
                key={idx}
                className="overflow-hidden rounded-2xl border border-line bg-surface"
              >
                <div className="h-44 w-full animate-pulse bg-surface-soft" />
                <div className="space-y-3 p-5">
                  <div className="h-3 w-28 animate-pulse rounded bg-surface-soft" />
                  <div className="h-5 w-4/5 animate-pulse rounded bg-surface-soft" />
                  <div className="h-4 w-full animate-pulse rounded bg-surface-soft" />
                  <div className="h-4 w-2/3 animate-pulse rounded bg-surface-soft" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredItems.length > 0 ? (
          <>
            <div
              id="ritual-guide-list"
              className="grid grid-cols-1 gap-4 md:grid-cols-2 md:gap-6 lg:grid-cols-3"
            >
              {visibleItems.map((item) => {
                const isHighlight = item.id === "chuan-bi-ngay-ram";
                const isSaved = savedRitualIds.has(item.id);
                const summary = checklistSummaries.get(item.id) ?? {
                  total: 0,
                  completed: 0,
                  status: "none" as const,
                };
                const href = `/ritual-detail?ritualId=${encodeURIComponent(
                  item.id,
                )}`;

                const handleOpen = (
                  event: React.MouseEvent<HTMLAnchorElement>,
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
                  onSelectRitual(item.id);
                };

                return (
                  <Card
                    key={item.id}
                    className={`group flex flex-col overflow-hidden rounded-2xl border bg-surface transition-all duration-300 hover:shadow-md ${
                      isHighlight
                        ? "border-accent/55 ring-1 ring-accent/15"
                        : "border-line hover:border-accent/45"
                    }`}
                  >
                    <div className="flex items-start gap-4 p-4 md:block md:p-0">
                      <RitualCardMedia
                        image={item.image}
                        title={item.title}
                        occasion={item.occasion}
                        approvedByContent={item.imageApproved === true}
                      />

                      <div className="min-w-0 flex-1 md:p-5">
                        <div className="mb-1.5 flex items-start justify-between gap-2">
                          <p className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-accent">
                            <span>{item.occasion}</span>
                            <span aria-hidden="true" className="text-muted">
                              ·
                            </span>
                            <span>
                              {item.region === "all"
                                ? "Thích ứng đa vùng"
                                : item.region}
                            </span>
                          </p>

                          <button
                            type="button"
                            aria-pressed={isSaved}
                            aria-label={
                              isSaved
                                ? `Bỏ lưu hướng dẫn ${item.title}`
                                : `Lưu hướng dẫn ${item.title}`
                            }
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleBookmark(item);
                            }}
                            className={`ritual-card-bookmark shrink-0 ${
                              isSaved ? "ritual-card-bookmark--saved" : ""
                            }`}
                          >
                            <Bookmark
                              className={`h-3.5 w-3.5 ${
                                isSaved ? "fill-current" : ""
                              }`}
                              aria-hidden="true"
                            />
                          </button>
                        </div>

                        <h2 className="mb-2 font-display text-base font-bold leading-snug text-ink transition-colors group-hover:text-accent md:text-lg">
                          <a
                            href={href}
                            onClick={handleOpen}
                            className="rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                          >
                            {item.title}
                          </a>
                        </h2>

                        <p className="line-clamp-2 text-sm leading-relaxed text-muted">
                          {item.desc}
                        </p>

                        {summary.status !== "none" && (
                          <p
                            className={`mt-2.5 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                              summary.status === "done"
                                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                : "border-accent/25 bg-accent-soft text-accent"
                            }`}
                          >
                            <CheckCircle2
                              className="h-3 w-3 shrink-0"
                              aria-hidden="true"
                            />
                            <span>
                              {summary.status === "done"
                                ? `Đã chuẩn bị xong (${summary.completed}/${summary.total})`
                                : `Đang chuẩn bị ${summary.completed}/${summary.total} việc`}
                            </span>
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5 md:px-5">
                      <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                        <span>{item.stepsCount || "Gợi ý thực hành"}</span>
                        {item.timeEstimate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.timeEstimate}</span>
                          </>
                        )}
                      </p>

                      <a
                        href={href}
                        onClick={handleOpen}
                        aria-label={`Xem hướng dẫn: ${item.title}`}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-accent hover:bg-accent-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      >
                        <span>Xem hướng dẫn</span>
                        <ArrowRight
                          className="h-4 w-4 transition-transform group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </a>
                    </div>
                  </Card>
                );
              })}
            </div>

            <div className="mb-10 mt-6 flex flex-col items-center gap-3">
              <p
                role="status"
                aria-live="polite"
                aria-atomic="true"
                className="text-sm text-muted"
              >
                Đang hiển thị {visibleItems.length} / {filteredItems.length}{" "}
                hướng dẫn.
              </p>

              {filteredItems.length > 6 && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={!hasMoreItems}
                  aria-controls="ritual-guide-list"
                  onClick={() => setVisibleCount((count) => count + 6)}
                  className="min-h-11 w-full cursor-pointer sm:w-auto"
                >
                  {hasMoreItems
                    ? `Xem thêm ${Math.min(
                        6,
                        filteredItems.length - visibleItems.length,
                      )} hướng dẫn`
                    : "Đã hiển thị tất cả"}
                </Button>
              )}
            </div>
          </>
        ) : (
          <div className="mb-16 rounded-card border border-line bg-surface p-8 text-center sm:p-12">
            <h2 className="mb-3 font-display text-xl font-semibold text-ink">
              {loadError
                ? "Chưa tải được hướng dẫn"
                : rituals.length === 0
                  ? "Cẩm nang đang được cập nhật"
                  : onlySaved && savedRitualIds.size === 0
                    ? "Bạn chưa lưu hướng dẫn nào"
                    : "Không tìm thấy hướng dẫn phù hợp"}
            </h2>

            <p
              role={loadError ? "alert" : "status"}
              className="mb-5 text-sm leading-relaxed text-muted"
            >
              {loadError
                ? loadError
                : rituals.length === 0
                  ? "Chưa có hướng dẫn được phát hành. Bạn có thể quay lại sau."
                  : onlySaved && savedRitualIds.size === 0
                    ? "Chạm biểu tượng dấu trang trên từng thẻ nghi lễ để lưu lại và xem nhanh khi cần chuẩn bị."
                    : "Hãy thử từ khóa khác hoặc đặt lại bộ lọc."}
            </p>

            {loadError && (
              <Button
                type="button"
                onClick={() => {
                  setLoadAttempt((value) => value + 1);
                }}
              >
                Tải lại hướng dẫn
              </Button>
            )}

            {!loadError && rituals.length > 0 && hasActiveFilter && (
              <Button
                type="button"
                variant="outline"
                onClick={handleResetFilters}
              >
                Đặt lại bộ lọc
              </Button>
            )}
          </div>
        )}
      </main>
    </div>
  );
};

import React, { useEffect, useMemo, useRef, useState } from "react";
import "../styles/CulturalMapScreen.css";
import {
  ArrowRight,
  Compass,
  ExternalLink,
  MapPin,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { loadCultureArticles } from "../data/contentService";
import { getMapProvinceName, HERITAGE_SITES } from "../data/heritageSites";
import {
  cleanSpiritualRelevance,
  countHeritageByRegion,
  filterMapHeritageSites,
  formatHeritageSourceHost,
  groupHeritageByMapProvince,
} from "../data/culturalMapData";
import {
  VIETNAM_CENTRAL_PATHS,
  VIETNAM_NORTH_PATHS,
  VIETNAM_SOUTH_PATHS,
} from "../data/vietnamMapData";

export type CultureRegionSlug = "north" | "central" | "south";

interface CulturalMapScreenProps {
  onBackToCulture: () => void;
  onSelectRegion: (region: CultureRegionSlug) => void;
}

interface ProvincePosition {
  x: number;
  y: number;
}

const REGIONS: Record<
  CultureRegionSlug,
  {
    title: string;
    subtitle: string;
    image: string;
    description: string;
    color: string;
    paths: typeof VIETNAM_NORTH_PATHS;
  }
> = {
  north: {
    title: "Bắc Bộ",
    subtitle: "Di sản và thực hành văn hóa miền Bắc",
    image: "/images/temple_bac_bo.jpg",
    description:
      "Các di sản và thực hành văn hóa tiêu biểu của miền Bắc, được sắp xếp theo địa phương.",
    color: "#991b1b",
    paths: VIETNAM_NORTH_PATHS,
  },
  central: {
    title: "Trung Bộ",
    subtitle: "Di sản và thực hành văn hóa miền Trung",
    image: "/images/hue_trung_bo.jpg",
    description:
      "Các di sản và thực hành văn hóa tiêu biểu của miền Trung, được sắp xếp theo địa phương.",
    color: "#d97706",
    paths: VIETNAM_CENTRAL_PATHS,
  },
  south: {
    title: "Nam Bộ",
    subtitle: "Di sản và thực hành văn hóa miền Nam",
    image: "/images/mekong_nam_bo.jpg",
    description:
      "Các di sản và thực hành văn hóa tiêu biểu của miền Nam, được sắp xếp theo địa phương.",
    color: "#348b78",
    paths: VIETNAM_SOUTH_PATHS,
  },
};

const REGION_ORDER: CultureRegionSlug[] = ["north", "central", "south"];

const GEO_REFERENCE = {
  coastLongitude: 109.5,
  coastX: 680,
  northLatitude: 23.3,
  northY: 55,
  xPerDegree: 68,
  yPerDegree: 58,
};
const toMapPoint = (latitude: number, longitude: number): ProvincePosition => ({
  x:
    GEO_REFERENCE.coastX +
    (longitude - GEO_REFERENCE.coastLongitude) * GEO_REFERENCE.xPerDegree,
  y:
    GEO_REFERENCE.northY +
    (GEO_REFERENCE.northLatitude - latitude) * GEO_REFERENCE.yPerDegree,
});

const ARCHIPELAGOS = [
  {
    name: "Quần đảo Hoàng Sa",
    administration: "Đặc khu Hoàng Sa · TP. Đà Nẵng",
    source: "Tọa độ các đảo · UBND TP. Đà Nẵng",
    url: "https://danang.gov.vn/vi/web/dng/w/ubnd-huyen-hoang-sa-i",
    administrativeSource: "Nghị quyết 1659/NQ-UBTVQH15",
    administrativeUrl:
      "https://xaydungchinhsach.chinhphu.vn/toan-van-nghi-quyet-so-1659-nq-ubtvqh15-sap-xep-cac-dvhc-cap-xa-cua-thanh-pho-da-nang-nam-2025-119250616202714604.htm",
    islands: [
      { name: "Đá Bắc", lat: 17 + 6 / 60, lon: 111 + 30.8 / 60 },
      { name: "Hoàng Sa", lat: 16 + 32 / 60, lon: 111 + 36.7 / 60 },
      { name: "Hữu Nhật", lat: 16 + 30.3 / 60, lon: 111 + 35.3 / 60 },
      { name: "Duy Mộng", lat: 16 + 27.6 / 60, lon: 111 + 35.3 / 60 },
      { name: "Quang Hòa", lat: 16 + 26.9 / 60, lon: 111 + 42.7 / 60 },
      { name: "Quang Ảnh", lat: 16 + 27 / 60, lon: 111 + 30.8 / 60 },
      { name: "Bạch Quy", lat: 16 + 3.5 / 60, lon: 111 + 46.9 / 60 },
      { name: "Tri Tôn", lat: 15 + 47.2 / 60, lon: 111 + 11.8 / 60 },
      { name: "Ốc Tai Voi", lat: 15 + 44 / 60, lon: 112 + 14.1 / 60 },
      { name: "Ốc Hoa", lat: 16 + 34 / 60, lon: 111 + 40 / 60 },
      { name: "Ba Ba", lat: 16 + 33.8 / 60, lon: 111 + 41.5 / 60 },
      { name: "Lưỡi Liềm", lat: 16 + 30.5 / 60, lon: 111 + 46.2 / 60 },
      { name: "Hải Sâm", lat: 16 + 28 / 60, lon: 111 + 35.5 / 60 },
      { name: "Đá Lồi", lat: 16 + 15 / 60, lon: 111 + 41 / 60 },
      { name: "Chim Én", lat: 16 + 20.8 / 60, lon: 112 + 2.6 / 60 },
      { name: "Xà Cừ", lat: 16 + 34.9 / 60, lon: 111 + 42.9 / 60 },
      { name: "Ngự Bình", lat: 16 + 27.5 / 60, lon: 111 + 39 / 60 },
    ],
  },
  {
    name: "Quần đảo Trường Sa",
    administration: "Đặc khu Trường Sa · tỉnh Khánh Hòa",
    source: "Tọa độ đảo · Tạp chí Khoa học và Công nghệ Biển",
    url: "https://vjs.ac.vn/jmst/article/download/2582/pdf/8506",
    administrativeSource: "Nghị quyết 1667/NQ-UBTVQH15",
    administrativeUrl:
      "https://xaydungchinhsach.chinhphu.vn/toan-van-nghi-quyet-so-1667-nq-ubtvqh15-sap-xep-cac-dvhc-cap-xa-cua-tinh-khanh-hoa-nam-2025-119250616200424907.htm",
    islands: [
      { name: "Song Tử Tây", lat: 11 + 26 / 60, lon: 114 + 20 / 60 },
      { name: "Đá Nam", lat: 11 + 23 / 60, lon: 114 + 18 / 60 },
      { name: "Ba Bình", lat: 10 + 23 / 60, lon: 114 + 22 / 60 },
      { name: "Sơn Ca", lat: 10 + 23 / 60, lon: 114 + 28 / 60 },
      { name: "Nam Yết", lat: 10 + 11 / 60, lon: 114 + 22 / 60 },
      { name: "Sinh Tồn", lat: 9 + 52 / 60, lon: 114 + 19 / 60 },
      { name: "Đá Tây", lat: 8 + 52 / 60, lon: 112 + 15 / 60 },
      { name: "Tốc Tan", lat: 8 + 9 / 60, lon: 114 + 6 / 60 },
      { name: "Thuyền Chài", lat: 8 + 10 / 60, lon: 113 + 18 / 60 },
      { name: "Trường Sa", lat: 8 + 38 / 60, lon: 114 + 25 / 60 },
    ],
  },
] as const;

const ARCHIPELAGO_LABELS = ARCHIPELAGOS.map((archipelago) => {
  const points = archipelago.islands.map((island) =>
    toMapPoint(island.lat, island.lon),
  );
  return {
    ...archipelago,
    points,
    center: points.reduce(
      (sum, point) => ({
        x: sum.x + point.x / points.length,
        y: sum.y + point.y / points.length,
      }),
      { x: 0, y: 0 },
    ),
  };
});
const ISLAND_OUTLINES = [
  "M-5.8-1.2 C-4.7-3.9-1.8-4.5.2-3.2 C2.1-4.7 5.3-2.5 5.7-.3 C6.2 2.4 2.9 4.4.4 3.5 C-1.5 5-5 3.7-5.8 1.8 C-6.2.8-6.2-.2-5.8-1.2Z",
  "M-5.1-.4 C-3.9-2.7-2-2.3-.7-4 C1.1-5.2 4.4-2.7 4.2-.8 C6.2.7 3.5 3.9 1.3 3.4 C-.8 4.7-4.7 2.2-5.1-.4Z",
  "M-5.7.2 C-4.1-1.2-4.2-3.4-1.6-3.1 C.2-4.4 1.4-2.2 3.8-2.5 C5.5-.6 3.1 1.1 4.2 2.6 C2.5 4.2.4 2.7-1.4 3.7 C-3.6 3.4-5.8 2.4-5.7.2Z",
  "M-4.7-1.8 C-2.2-4.1-.7-2.2 1-3.4 C3.4-3.1 5.2-1 4.1.4 C4.7 2.6 1.8 3.8-.2 2.9 C-2.1 4.3-5.4 1.2-4.7-1.8Z",
] as const;

export const CulturalMapScreen: React.FC<CulturalMapScreenProps> = ({
  onBackToCulture,
  onSelectRegion,
}) => {
  const [activeRegion, setActiveRegion] =
    useState<CultureRegionSlug>("central");
  const [selectedProvince, setSelectedProvince] = useState<string | null>(null);
  const [selectedArchipelago, setSelectedArchipelago] = useState<string | null>(
    null,
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [heritagePage, setHeritagePage] = useState(1);
  const [articleCountByRegion, setArticleCountByRegion] = useState<
    Record<string, number>
  >({});
  const [provincePositions, setProvincePositions] = useState<
    Record<string, ProvincePosition>
  >({});
  const mapRef = useRef<SVGSVGElement>(null);
  const current = REGIONS[activeRegion];

  useEffect(() => {
    const positions: Record<string, ProvincePosition> = {};
    mapRef.current
      ?.querySelectorAll<SVGPathElement>("[data-province]")
      .forEach((path) => {
        const box = path.getBBox();
        positions[path.dataset.province!] = {
          x: box.x + box.width / 2,
          y: box.y + box.height / 2,
        };
      });
    setProvincePositions(positions);
  }, []);

  useEffect(() => {
    let active = true;
    void loadCultureArticles()
      .then((items) => {
        if (!active) return;
        const counts: Record<string, number> = {};
        for (const item of items) {
          if (item.verified !== true) continue;
          const region = typeof item.region === "string" ? item.region : "";
          if (region) counts[region] = (counts[region] ?? 0) + 1;
        }
        setArticleCountByRegion(counts);
      })
      .catch(() => {
        // Không chặn trải nghiệm bản đồ nếu BE tạm thời chưa phản hồi.
      });
    return () => {
      active = false;
    };
  }, []);

  const sitesByMapProvince = useMemo(
    () => groupHeritageByMapProvince(HERITAGE_SITES, getMapProvinceName),
    [],
  );

  const regionSiteCounts = useMemo(
    () => countHeritageByRegion(HERITAGE_SITES),
    [],
  );

  const filteredHeritageSites = useMemo(
    () =>
      filterMapHeritageSites(HERITAGE_SITES, {
        regionTitle: current.title,
        selectedMapProvince: selectedProvince,
        searchQuery,
        resolveProvince: getMapProvinceName,
      }),
    [current.title, selectedProvince, searchQuery],
  );

  const pageSize = 4;
  const heritagePageCount = Math.max(
    1,
    Math.ceil(filteredHeritageSites.length / pageSize),
  );
  const visibleHeritageSites = filteredHeritageSites.slice(
    (heritagePage - 1) * pageSize,
    heritagePage * pageSize,
  );
  const selectedIslandGroup = ARCHIPELAGOS.find(
    (archipelago) => archipelago.name === selectedArchipelago,
  );
  const regionArticleCount = articleCountByRegion[current.title] ?? 0;

  const chooseRegion = (region: CultureRegionSlug) => {
    setActiveRegion(region);
    setSelectedProvince(null);
    setSelectedArchipelago(null);
    setSearchQuery("");
    setHeritagePage(1);
  };

  const onRegionKeyDown = (
    event: React.KeyboardEvent<SVGGElement>,
    region: CultureRegionSlug,
  ) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      chooseRegion(region);
    }
  };

  return (
    <div className="screen-shell">
      <main className="page-container max-w-screen-2xl py-4 sm:py-5 space-y-4">
        {/* Top Breadcrumb & Real Stats Pill */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-muted">
          <nav aria-label="Đường dẫn" className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToCulture}
              className="hover:text-accent cursor-pointer transition-colors"
            >
              Khám phá
            </button>
            <span aria-hidden="true">/</span>
            <span className="text-accent font-semibold">
              Bản đồ di sản ba miền
            </span>
          </nav>

          <div className="inline-flex items-center gap-2 self-start sm:self-auto rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-medium text-ink tabular-nums">
            <span
              className="w-1.5 h-1.5 rounded-full bg-accent"
              aria-hidden="true"
            />
            <span>3 miền · {HERITAGE_SITES.length} di sản đối chiếu</span>
          </div>
        </div>

        {/* Compact Header (keeps Vietnam SVG map above the fold) */}
        <header className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3">
          <div className="space-y-1">
            <h1
              tabIndex={-1}
              className="map-page-title font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink"
            >
              Một dải đất, ba miền di sản
            </h1>
            <p className="text-sm text-muted leading-relaxed">
              Chọn miền, tỉnh thành hoặc quần đảo trên bản đồ để tra cứu di sản
              và nguồn đối chiếu chính thống.
            </p>
          </div>

          <div
            className="flex gap-2 overflow-x-auto pb-0.5"
            aria-label="Chọn miền văn hóa"
          >
            {REGION_ORDER.map((region) => {
              const isActive = activeRegion === region;
              const title = REGIONS[region].title;
              const count = regionSiteCounts[title] ?? 0;
              return (
                <button
                  key={region}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => chooseRegion(region)}
                  className={`map-region-tab ${
                    isActive ? "map-region-tab--active" : ""
                  }`}
                >
                  <span>{title}</span>
                  <span className="map-region-count">({count})</span>
                </button>
              );
            })}
          </div>
        </header>

        <div className="culture-map-layout">
          {/* Left: Interactive Vietnam SVG Map */}
          <section className="map-panel w-full min-w-0 lg:sticky lg:top-20 lg:self-start space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
              <div className="flex items-center gap-2 font-display text-base font-semibold text-ink">
                <Compass
                  className="h-4 w-4 text-accent"
                  aria-hidden="true"
                />
                <span>Bản đồ văn hóa</span>
              </div>
              <span className="rounded-full bg-surface-soft px-3 py-1 text-xs font-medium text-muted">
                Chạm miền, tỉnh hoặc quần đảo
              </span>
            </div>

            <div className="map-canvas-frame">
              <div aria-hidden="true" className="map-canvas-grid" />
              <div className="pointer-events-none absolute left-3.5 top-3.5 z-10 rounded-lg border border-line bg-surface/90 px-3 py-1.5 shadow-sm backdrop-blur-sm">
                <p className="text-[10px] font-bold tracking-[0.14em] text-muted">
                  VIỆT NAM
                </p>
                <p className="font-display text-sm font-semibold text-ink">
                  Dải đất di sản
                </p>
              </div>
              <svg
                ref={mapRef}
                viewBox="190 20 1090 1080"
                className="relative z-[1] h-full w-full select-none drop-shadow-[0_8px_8px_rgba(76,43,31,0.20)]"
                role="group"
                aria-labelledby="culture-map-title culture-map-desc"
              >
                <title id="culture-map-title">
                  Bản đồ minh họa văn hóa ba miền Việt Nam
                </title>
                <desc id="culture-map-desc">
                  Chọn Bắc Bộ, Trung Bộ hoặc Nam Bộ trên bản đồ để xem các điểm
                  thông tin di sản.
                </desc>
                <defs>
                  <linearGradient
                    id="region-north"
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor="#d94d56" />
                    <stop offset="100%" stopColor="#941b2a" />
                  </linearGradient>
                  <linearGradient
                    id="region-central"
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor="#f59e0b" />
                    <stop offset="100%" stopColor="#b45309" />
                  </linearGradient>
                  <linearGradient
                    id="region-south"
                    x1="0%"
                    y1="0%"
                    x2="100%"
                    y2="100%"
                  >
                    <stop offset="0%" stopColor="#a5d3c3" />
                    <stop offset="100%" stopColor="#348b78" />
                  </linearGradient>
                  <filter
                    id="selected-region-glow"
                    x="-25%"
                    y="-15%"
                    width="150%"
                    height="130%"
                  >
                    <feGaussianBlur stdDeviation="3" result="blur" />
                    <feMerge>
                      <feMergeNode in="blur" />
                      <feMergeNode in="SourceGraphic" />
                    </feMerge>
                  </filter>
                </defs>
                <text
                  x="1050"
                  y="610"
                  textAnchor="middle"
                  className="map-sea-label font-display"
                >
                  BIỂN ĐÔNG
                </text>
                {REGION_ORDER.map((slug) => {
                  const region = REGIONS[slug];
                  const active = activeRegion === slug;
                  return (
                    <g
                      key={slug}
                      role="button"
                      tabIndex={0}
                      aria-label={`Chọn ${region.title}`}
                      aria-pressed={active}
                      onClick={() => chooseRegion(slug)}
                      onKeyDown={(event) => onRegionKeyDown(event, slug)}
                      className="cursor-pointer outline-none"
                      filter={active ? "url(#selected-region-glow)" : undefined}
                    >
                      {region.paths.map((province) => {
                        const count =
                          sitesByMapProvince[province.name]?.length ?? 0;
                        return (
                          <path
                            key={province.id}
                            data-province={province.name}
                            d={province.d}
                            fill={
                              slug === "central"
                                ? "url(#region-central)"
                                : slug === "north"
                                  ? "url(#region-north)"
                                  : "url(#region-south)"
                            }
                            fillOpacity={active ? 1 : 0.76}
                            stroke={
                              count
                                ? "#9b1c28"
                                : slug === "central"
                                  ? "#b45309"
                                  : slug === "north"
                                    ? "#6f1620"
                                    : "#246c5e"
                            }
                            strokeOpacity={count ? 0.95 : active ? 0.78 : 0.58}
                            strokeWidth={count ? 1.55 : active ? 1.15 : 0.85}
                            strokeLinejoin="round"
                            className={`transition-opacity duration-200 hover:opacity-100 ${count ? "cursor-pointer" : ""}`}
                            onClick={
                              count
                                ? (event) => {
                                    event.stopPropagation();
                                    setActiveRegion(slug);
                                    setSelectedArchipelago(null);
                                    setSelectedProvince(province.name);
                                    setHeritagePage(1);
                                  }
                                : undefined
                            }
                          >
                            <title>
                              {province.name}
                              {count
                                ? ` · ${count} di sản trong dữ liệu`
                                : " · chưa có mục trong dữ liệu đính kèm"}
                            </title>
                          </path>
                        );
                      })}
                    </g>
                  );
                })}
                {ARCHIPELAGO_LABELS.map((archipelago) => (
                  <g
                    key={archipelago.name}
                    role="button"
                    tabIndex={0}
                    aria-pressed={selectedArchipelago === archipelago.name}
                    aria-label={`Chọn ${archipelago.name}, ${archipelago.islands.length} đảo, đá và bãi tiêu biểu; ${archipelago.administration}`}
                    onClick={() => {
                      setSelectedProvince(null);
                      setSelectedArchipelago(archipelago.name);
                      setHeritagePage(1);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelectedProvince(null);
                        setSelectedArchipelago(archipelago.name);
                        setHeritagePage(1);
                      }
                    }}
                    className="cursor-pointer outline-none"
                  >
                    {archipelago.points.map((point, index) => (
                      <g
                        key={`${archipelago.name}-${index}`}
                        transform={`translate(${point.x} ${point.y}) rotate(${(index * 37) % 90})`}
                      >
                        <circle r="10" fill="transparent" />
                        <path
                          d={ISLAND_OUTLINES[index % ISLAND_OUTLINES.length]}
                          fill={
                            selectedArchipelago === archipelago.name
                              ? "#1b5965"
                              : "#326d76"
                          }
                          stroke="#fffaf1"
                          strokeWidth="1.5"
                          strokeLinejoin="round"
                          vectorEffect="non-scaling-stroke"
                        >
                          <title>{archipelago.islands[index].name}</title>
                        </path>
                        <path
                          d="M-2.8.2 Q0-1.8 2.6-.2"
                          fill="none"
                          stroke="#b8d2cb"
                          strokeWidth=".8"
                          strokeLinecap="round"
                        />
                      </g>
                    ))}
                    <path
                      d={`M${archipelago.center.x + 8} ${archipelago.center.y}h12`}
                      stroke="#245d67"
                      strokeWidth="1.25"
                      strokeDasharray="2 2"
                    />
                    <text
                      x={archipelago.center.x + 23}
                      y={archipelago.center.y - 3}
                      textAnchor="start"
                      fontSize="11"
                      fontWeight="700"
                      className="map-archipelago-title"
                    >
                      {archipelago.name}
                    </text>
                    <text
                      x={archipelago.center.x + 23}
                      y={archipelago.center.y + 11}
                      textAnchor="start"
                      fontSize="8"
                      fontWeight="600"
                      className="map-archipelago-sub"
                    >
                      {archipelago.administration}
                    </text>
                    <title>
                      {archipelago.name} · chọn để xem thông tin địa danh biển
                      đảo
                    </title>
                  </g>
                ))}
                {Object.entries(sitesByMapProvince).flatMap(
                  ([mapProvinceName, sites]) => {
                    const position = provincePositions[mapProvinceName];
                    if (!position) return [];
                    const provinceRegion = sites[0]?.region;
                    const regionSlug = REGION_ORDER.find(
                      (slug) => REGIONS[slug].title === provinceRegion,
                    );
                    if (!regionSlug) return [];
                    const isSelected = selectedProvince === mapProvinceName;
                    return [
                      <g
                        key={mapProvinceName}
                        role="button"
                        tabIndex={0}
                        aria-label={`${mapProvinceName}, ${sites.length} di sản`}
                        onClick={() => {
                          setActiveRegion(regionSlug);
                          setSelectedProvince(mapProvinceName);
                          setSelectedArchipelago(null);
                          setHeritagePage(1);
                        }}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            setActiveRegion(regionSlug);
                            setSelectedProvince(mapProvinceName);
                            setSelectedArchipelago(null);
                            setHeritagePage(1);
                          }
                        }}
                        className="cursor-pointer outline-none"
                      >
                        <circle
                          cx={position.x}
                          cy={position.y}
                          r={
                            isSelected
                              ? Math.min(16, 9 + sites.length)
                              : Math.min(13, 6 + sites.length)
                          }
                          fill={
                            isSelected
                              ? "#c2410c"
                              : activeRegion === regionSlug
                                ? "#9b1c28"
                                : "#854d0e"
                          }
                          fillOpacity={activeRegion === regionSlug ? 1 : 0.75}
                          stroke={isSelected ? "#fef08a" : "#fffaf0"}
                          strokeWidth={isSelected ? 3.5 : 2}
                          className="transition-all duration-200"
                        />
                        <text
                          x={position.x}
                          y={position.y + 3.5}
                          textAnchor="middle"
                          fontSize={isSelected ? "9" : "8"}
                          fontWeight="700"
                          fill="#fffaf0"
                        >
                          {sites.length}
                        </text>
                        <title>
                          {mapProvinceName}: {sites.length} di sản
                        </title>
                      </g>,
                    ];
                  },
                )}
              </svg>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border border-line bg-surface-soft/70 px-3 py-2 text-xs">
              {REGION_ORDER.map((slug) => (
                <button
                  key={slug}
                  type="button"
                  onClick={() => chooseRegion(slug)}
                  className="inline-flex min-h-8 items-center gap-2 rounded px-1 font-medium text-ink hover:text-accent cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
                >
                  <span
                    className="h-3 w-3 rounded-full border border-black/15"
                    style={{ backgroundColor: REGIONS[slug].color }}
                  />
                  {REGIONS[slug].title}
                </button>
              ))}
              <span className="ml-auto inline-flex items-center gap-1.5 text-muted">
                <MapPin className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                <span>Số trên chấm là số mục di sản</span>
              </span>
            </div>

            <p className="text-xs leading-relaxed text-muted">
              Bản đồ mang tính ước lệ văn hóa và gợi mở không gian di sản tâm
              linh dân tộc, không dùng làm bản đồ đo đạc địa giới hành chính.
            </p>
          </section>

          {/* Right: Region Details, Quick Search & Official Sources */}
          <section className="map-panel w-full min-w-0 overflow-hidden p-0">
            <div className="relative h-44 sm:h-48 overflow-hidden bg-surface-soft">
              <img
                src={current.image}
                alt={`Ảnh minh họa ${current.title}`}
                className="h-full w-full object-cover object-center"
              />
              <span className="absolute left-4 top-4 rounded-full border border-white/40 bg-black/55 px-3 py-1 text-xs font-semibold text-white backdrop-blur-xs">
                {current.title}
              </span>
            </div>

            <div className="space-y-4 p-5 sm:p-6">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-semibold text-ink leading-snug">
                  {current.subtitle}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-muted">
                  {current.description}
                </p>
              </div>

              {!selectedArchipelago && (
                <section
                  aria-labelledby="heritage-points-heading"
                  className="space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <MapPin
                        className="h-4 w-4 text-accent"
                        aria-hidden="true"
                      />
                      <h3
                        id="heritage-points-heading"
                        className="font-display text-base font-semibold text-ink"
                      >
                        {selectedProvince
                          ? `Di sản tại ${selectedProvince}`
                          : `Điểm đến di sản · ${current.title}`}
                      </h3>
                      <span className="rounded-full border border-line bg-surface-soft px-2 py-0.5 text-[11px] font-medium text-muted tabular-nums">
                        {filteredHeritageSites.length}
                      </span>
                    </div>
                    {selectedProvince && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedProvince(null);
                          setHeritagePage(1);
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-accent/10 px-2.5 py-1 text-xs font-semibold text-accent hover:bg-accent/20 cursor-pointer transition-colors"
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                        <span>Hiện tất cả {current.title}</span>
                      </button>
                    )}
                  </div>

                  {/* Quick Heritage Search */}
                  <div className="relative">
                    <Search
                      className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      aria-label="Tìm di sản hoặc tỉnh thành"
                      value={searchQuery}
                      onChange={(event) => {
                        setSearchQuery(event.target.value);
                        setHeritagePage(1);
                      }}
                      placeholder="Tìm tên di sản hoặc tỉnh thành (cũ / mới)…"
                      className="map-search-input"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        aria-label="Xóa từ khóa tìm kiếm di sản"
                        onClick={() => {
                          setSearchQuery("");
                          setHeritagePage(1);
                        }}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-full text-muted hover:bg-surface-soft hover:text-ink cursor-pointer transition-colors absolute right-2 top-1/2 -translate-y-1/2"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    {filteredHeritageSites.length > 0 ? (
                      <>
                        {visibleHeritageSites.map((site) => {
                          const sourceHost = formatHeritageSourceHost(
                            site.source_url,
                          );
                          return (
                            <article key={site.id} className="map-site-card space-y-2">
                              <div className="flex flex-wrap items-start justify-between gap-2">
                                <div className="text-xs">
                                  {site.province_legacy ===
                                  site.province_current ? (
                                    <p className="inline-flex items-center gap-1 font-semibold text-ink">
                                      <MapPin
                                        className="w-3.5 h-3.5 text-accent shrink-0"
                                        aria-hidden="true"
                                      />
                                      <span>{site.province_current}</span>
                                    </p>
                                  ) : (
                                    <p className="text-muted leading-snug">
                                      <span>Hồ sơ gốc: {site.province_legacy}</span>
                                      <span className="mx-1.5" aria-hidden="true">
                                        →
                                      </span>
                                      <strong className="text-ink">
                                        {site.province_current}
                                      </strong>
                                    </p>
                                  )}
                                </div>
                                <span className="rounded-full border border-line bg-surface px-2 py-0.5 text-[10px] font-semibold text-accent">
                                  Di sản
                                </span>
                              </div>

                              <h4 className="font-semibold text-ink text-sm sm:text-[15px] leading-snug">
                                {site.name}
                              </h4>

                              <p className="text-xs leading-relaxed text-muted">
                                {cleanSpiritualRelevance(
                                  site.category,
                                  site.spiritual_relevance,
                                )}
                              </p>

                              {sourceHost && (
                                <div className="pt-1.5 border-t border-line/60 flex items-center justify-between gap-2 text-[11px] text-muted">
                                  <span className="truncate">
                                    Nguồn: {site.source_name || sourceHost}
                                  </span>
                                  <a
                                    href={site.source_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex shrink-0 items-center gap-1 font-semibold text-accent hover:underline"
                                  >
                                    <span>Đối chiếu</span>
                                    <ExternalLink
                                      className="w-3 h-3"
                                      aria-hidden="true"
                                    />
                                  </a>
                                </div>
                              )}
                            </article>
                          );
                        })}

                        {heritagePageCount > 1 && (
                          <nav
                            aria-label="Phân trang di sản"
                            className="flex items-center justify-between gap-3 rounded-xl border border-line bg-surface-soft/50 px-3 py-2"
                          >
                            <button
                              type="button"
                              disabled={heritagePage <= 1}
                              onClick={() =>
                                setHeritagePage((page) => Math.max(1, page - 1))
                              }
                              className="tltl-btn-secondary min-h-10 px-3.5 text-xs disabled:opacity-50"
                            >
                              Trang trước
                            </button>
                            <span className="text-xs font-medium text-muted tabular-nums">
                              Trang {heritagePage} / {heritagePageCount}
                            </span>
                            <button
                              type="button"
                              disabled={heritagePage >= heritagePageCount}
                              onClick={() =>
                                setHeritagePage((page) =>
                                  Math.min(heritagePageCount, page + 1),
                                )
                              }
                              className="tltl-btn-secondary min-h-10 px-3.5 text-xs disabled:opacity-50"
                            >
                              Trang sau
                            </button>
                          </nav>
                        )}
                      </>
                    ) : (
                      <div className="rounded-xl border border-dashed border-line bg-surface-soft/35 p-4 text-center space-y-2.5">
                        <p className="text-sm text-muted">
                          Không tìm thấy di sản khớp với lựa chọn hiện tại.
                        </p>
                        {(searchQuery || selectedProvince) && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchQuery("");
                              setSelectedProvince(null);
                              setHeritagePage(1);
                            }}
                            className="tltl-btn-secondary min-h-9 px-3.5 text-xs"
                          >
                            Xóa bộ lọc
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </section>
              )}

              {selectedIslandGroup && (
                <section
                  aria-labelledby="archipelago-heading"
                  className="map-archipelago-card space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3
                        id="archipelago-heading"
                        className="font-display text-lg font-semibold"
                      >
                        {selectedIslandGroup.name}
                      </h3>
                      <p className="text-xs font-medium opacity-85 mt-0.5">
                        {selectedIslandGroup.administration} ·{" "}
                        {selectedIslandGroup.islands.length} đảo, đá & bãi tiêu
                        biểu
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedArchipelago(null)}
                      className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-2.5 text-xs font-semibold underline cursor-pointer"
                    >
                      Đóng
                    </button>
                  </div>

                  <p className="text-xs leading-relaxed opacity-90">
                    Vị trí các đảo, đá và bãi tiêu biểu được thể hiện theo tọa
                    độ địa lý. Đây là địa danh biển đảo, không tính chung vào
                    số lượng mục di sản đất liền.
                  </p>

                  <div className="flex flex-wrap gap-x-4 gap-y-1.5 pt-2 border-t border-current/15 text-xs">
                    <a
                      href={selectedIslandGroup.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold underline"
                    >
                      <span>{selectedIslandGroup.source}</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                    <a
                      href={selectedIslandGroup.administrativeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold underline"
                    >
                      <span>{selectedIslandGroup.administrativeSource}</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  </div>
                </section>
              )}

              <div className="flex items-start gap-2.5 rounded-xl border border-line bg-surface-soft/50 p-3.5 text-xs text-muted leading-relaxed">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-accent"
                  aria-hidden="true"
                />
                <p>
                  Địa danh giữ song song tên hồ sơ gốc và tên tỉnh/thành hiện
                  hành sau sáp nhập 2025 để thuận tiện tra cứu.
                </p>
              </div>

              <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-xs sm:text-sm text-muted tabular-nums">
                  {regionArticleCount > 0
                    ? `Có ${regionArticleCount} bài viết chuyên đề · ${current.title}`
                    : `Mở chuyên đề ${current.title}`}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectRegion(activeRegion)}
                  className="tltl-btn-primary min-h-11 px-5 shrink-0"
                >
                  <span>Khám phá miền này</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
};

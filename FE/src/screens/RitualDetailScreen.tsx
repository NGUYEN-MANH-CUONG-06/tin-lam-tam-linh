import { UnverifiedImage } from "../components/UnverifiedImage";
import React, { useState, useEffect, useMemo } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Bookmark,
  ShieldCheck,
  Clock,
  Home,
  Sparkles,
  Flower2,
  Info,
  Flame,
  CheckCircle2,
  RotateCcw,
  Waves,
  Heart,
  Landmark,
  Compass,
  Calendar,
} from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Badge } from "@/src/components/ui/badge";
import { Card } from "@/src/components/ui/card";
import { adaptRemoteRitual, type RitualGuideItem } from "../data/ritualData";
import {
  reconcileChecklistProgress,
  updateChecklistProgress,
} from "../data/ritualChecklistProgress";
import {
  clearRitualChecklistProgress,
  getRitualChecklistStorageKey,
} from "../data/ritualChecklistStorage";
import { selectRelatedRituals } from "../data/ritualGuideHelpers";
import { ApiError } from "../lib/api";
import { loadRitual, loadRituals } from "../data/contentService";
import { DetailNotFound } from "../components/DetailNotFound";
import {
  setReadingBookmark,
  useReadingBookmark,
} from "../hooks/useReadingBookmarks";
import { RitualPrayerSection } from "../components/RitualPrayerSection";
import { ScrollReveal } from "../components/ScrollReveal";
import { trackProductEvent } from "../data/productAnalytics";
import "../styles/RitualGuideScreen.css";

interface RitualDetailScreenProps {
  ritualId?: string;
  currentUserEmail?: string;
  onBackToRitualList: () => void;
  onSelectRelatedRitual: (id: string) => void;
  onGoToExperience?: () => void;
  onGoToRegionalExperience?: (
    kind: "chau-van" | "sea-prayer" | "southern-culture",
  ) => void;
  onGoToAncestorAltar?: () => void;
  onGoToGoodDay?: () => void;
  onGoToZen?: () => void;
}

interface RitualDetailLoaderProps extends RitualDetailScreenProps {
  ritual: RitualGuideItem;
  relatedRituals: RitualGuideItem[];
}

function renderRegionalIcon(region: string) {
  if (region.includes("Bắc")) {
    return <Landmark className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />;
  }
  if (region.includes("Trung")) {
    return <Waves className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />;
  }
  return <Compass className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />;
}

const RitualDetailContent: React.FC<RitualDetailLoaderProps> = ({
  ritual,
  relatedRituals,
  currentUserEmail,
  onBackToRitualList,
  onSelectRelatedRitual,
  onGoToExperience,
  onGoToRegionalExperience,
  onGoToAncestorAltar,
  onGoToGoodDay,
  onGoToZen,
}) => {
  const detail = ritual.detail!;

  const accountId = currentUserEmail?.trim().toLowerCase() || "guest";
  const checklistStorageKey = getRitualChecklistStorageKey(
    ritual.id,
    currentUserEmail,
  );

  const validChecklistIds = useMemo(
    () => new Set(detail.checklists.map((item) => item.id)),
    [detail.checklists],
  );
  const previousChecklist = useMemo(() => [], []);

  const readChecklist = (key: string): string[] => {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return [];
      const parsed: unknown = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((value): value is string => typeof value === "string");
    } catch {
      return [];
    }
  };

  const [checkedIds, setCheckedIds] = useState<string[]>(() =>
    readChecklist(checklistStorageKey),
  );

  const [readingProgress, setReadingProgress] = useState(0);
  const [ritualSaveError, setRitualSaveError] = useState("");
  const [heroImageError, setHeroImageError] = useState(false);

  useEffect(() => {
    setHeroImageError(false);
  }, [detail.heroImage]);

  const isBookmarked = useReadingBookmark(
    "ritual",
    ritual.id,
    currentUserEmail,
  );

  useEffect(() => {
    const handleScroll = () => {
      const totalHeight =
        document.documentElement.scrollHeight - window.innerHeight;
      if (totalHeight > 0) {
        const progress = Math.min(
          100,
          Math.max(0, (window.scrollY / totalHeight) * 100),
        );
        setReadingProgress(progress);
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    setCheckedIds(readChecklist(checklistStorageKey));
    setRitualSaveError("");
  }, [checklistStorageKey]);

  const reconciledProgress = reconcileChecklistProgress(
    checkedIds,
    previousChecklist,
    detail.checklists,
  );
  const completedChecklistCount = reconciledProgress.checkedIds.length;
  const isAllChecklistDone =
    detail.checklists.length > 0 &&
    completedChecklistCount === detail.checklists.length;

  const toggleCheck = (id: string) => {
    if (!validChecklistIds.has(id)) return;
    setRitualSaveError("");

    const currentValidIds = reconciledProgress.checkedIds;
    const nextCurrentIds = currentValidIds.includes(id)
      ? currentValidIds.filter((checkedId) => checkedId !== id)
      : [...currentValidIds, id];
    const updatedIds = updateChecklistProgress(
      checkedIds,
      nextCurrentIds,
      previousChecklist,
      detail.checklists,
    );

    try {
      localStorage.setItem(checklistStorageKey, JSON.stringify(updatedIds));
    } catch {
      setRitualSaveError(
        "Chưa lưu được tiến trình checklist trên thiết bị này. Vui lòng thử lại.",
      );
      return;
    }

    setCheckedIds(updatedIds);
    if (
      nextCurrentIds.length === detail.checklists.length &&
      completedChecklistCount < detail.checklists.length
    ) {
      trackProductEvent("ritual_checklist_completed");
    }
  };

  const handleResetChecklist = () => {
    if (!clearRitualChecklistProgress(checklistStorageKey)) {
      setRitualSaveError(
        "Chưa đặt lại được checklist trên thiết bị này. Tiến độ hiện tại được giữ nguyên.",
      );
      return;
    }
    setCheckedIds([]);
    setRitualSaveError("");
  };

  const handleToggleBookmark = () => {
    setRitualSaveError("");
    const saved = setReadingBookmark(
      "ritual",
      ritual.id,
      !isBookmarked,
      currentUserEmail,
      ritual.title,
    );

    if (!saved) {
      setRitualSaveError("Chưa cập nhật được dấu lưu bài. Hãy thử lại.");
    }
  };

  const continuationCards = [
    onGoToAncestorAltar && {
      key: "ancestor-altar",
      eyebrow: "Không gian tại gia",
      title: "Không gian gia tiên",
      desc: "Thắp hương tưởng niệm, xem lịch giỗ và giữ nếp tri ân tổ tiên.",
      icon: <Home className="h-4 w-4 text-accent" aria-hidden="true" />,
      onClick: onGoToAncestorAltar,
    },
    onGoToGoodDay && {
      key: "good-days",
      eyebrow: "Sắp xếp lịch",
      title: "Kế hoạch ngày dự định",
      desc: "Đối chiếu ngày âm – dương và chọn thời điểm thuận tiện cho gia đình.",
      icon: <Calendar className="h-4 w-4 text-accent" aria-hidden="true" />,
      onClick: onGoToGoodDay,
    },
    onGoToZen && {
      key: "zen",
      eyebrow: "An trú tâm trí",
      title: "Không gian tĩnh tâm",
      desc: "Thở chậm vài nhịp để lắng lại trước hoặc sau buổi lễ gia đình.",
      icon: <Sparkles className="h-4 w-4 text-accent" aria-hidden="true" />,
      onClick: onGoToZen,
    },
  ].filter(Boolean) as Array<{
    key: string;
    eyebrow: string;
    title: string;
    desc: string;
    icon: React.ReactNode;
    onClick: () => void;
  }>;

  const regionKind: "chau-van" | "sea-prayer" | "southern-culture" | null =
    ritual.region === "Bắc Bộ"
      ? "chau-van"
      : ritual.region === "Trung Bộ"
        ? "sea-prayer"
        : ritual.region === "Nam Bộ"
          ? "southern-culture"
          : null;

  return (
    <div className="screen-shell relative">
      {/* Top Design-System Reading Progress Bar */}
      <div
        className="ritual-detail-progress"
        style={{ width: `${readingProgress}%` }}
        aria-hidden="true"
      />

      <main className="page-container max-w-6xl pb-20 pt-4">
        {ritualSaveError && (
          <p
            role="alert"
            className="mb-5 rounded-xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm leading-relaxed text-danger"
          >
            {ritualSaveError}
          </p>
        )}

        {/* Top Breadcrumb & Reading Actions */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-line/60 pb-3 text-xs text-muted">
          <nav aria-label="Điều hướng" className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onBackToRitualList}
              className="flex cursor-pointer items-center gap-1 font-medium transition-colors hover:text-accent"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Khám phá</span>
            </button>
            <span className="text-muted/60" aria-hidden="true">
              /
            </span>
            <button
              type="button"
              onClick={onBackToRitualList}
              className="cursor-pointer font-medium transition-colors hover:text-accent"
            >
              Cẩm nang nghi lễ
            </button>
            <span className="text-muted/60" aria-hidden="true">
              /
            </span>
            <span className="max-w-[240px] truncate font-semibold text-accent sm:max-w-md">
              {ritual.title}
            </span>
          </nav>

          <button
            type="button"
            onClick={handleToggleBookmark}
            aria-pressed={isBookmarked}
            title={isBookmarked ? "Bỏ đánh dấu" : "Đánh dấu cẩm nang"}
            className={`inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
              isBookmarked
                ? "border-accent/45 bg-accent-soft text-accent"
                : "border-line bg-surface text-muted hover:border-accent/45 hover:text-accent"
            }`}
          >
            <Bookmark
              className={`h-3.5 w-3.5 ${isBookmarked ? "fill-current" : ""}`}
              aria-hidden="true"
            />
            <span>{isBookmarked ? "Đã lưu" : "Lưu"}</span>
          </button>
        </div>

        {/* Hero Title & Metadata Section */}
        <div className="mb-8">
          <Badge
            variant="outline"
            className="mb-3 border-accent/25 bg-accent-soft px-3 py-1 text-xs font-semibold uppercase tracking-wider text-accent"
          >
            Nếp sống gia đình & đạo hiếu Việt Nam
          </Badge>

          <h1 className="mb-3 font-display text-2xl font-bold leading-snug tracking-tight text-ink sm:text-4xl">
            {detail.fullTitle}
          </h1>

          {detail.heroImage && !heroImageError && (
            <ScrollReveal variant="scale" className="mb-6">
              <figure className="overflow-hidden rounded-3xl border border-line bg-surface shadow-sm">
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-surface-soft sm:aspect-[21/9]">
                  <UnverifiedImage
                    src={detail.heroImage}
                    alt={detail.heroCaption || detail.fullTitle}
                    allowExpand={true}
                    title={detail.fullTitle}
                    description={detail.heroCaption}
                    approvedByContent={detail.heroImageApproved === true}
                    onLoadError={() => setHeroImageError(true)}
                    className="h-full w-full object-cover object-[center_30%]"
                  />
                </div>
                {detail.heroCaption && (
                  <figcaption className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-line/60 bg-surface px-4 py-3 text-xs text-muted">
                    <span>{detail.heroCaption}</span>
                  </figcaption>
                )}
              </figure>
            </ScrollReveal>
          )}

          {detail.subtitle && (
            <p className="mb-5 max-w-3xl font-serif text-base leading-relaxed text-ink/85 sm:text-lg">
              {detail.subtitle}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 font-medium text-ink">
              <Check className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>
                {detail.steps.length
                  ? `${detail.steps.length} bước`
                  : "Chưa có bước hướng dẫn"}
              </span>
            </span>
            {ritual.timeEstimate && (
              <span className="flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 font-medium text-ink">
                <Clock className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                <span>{ritual.timeEstimate}</span>
              </span>
            )}
            <span className="flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1.5 font-medium text-ink">
              <Home className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              <span>
                {ritual.region === "all" ? "Thích ứng đa vùng" : ritual.region}
              </span>
            </span>
            <span className="flex items-center gap-1.5 rounded-full border border-accent/25 bg-accent-soft px-3 py-1.5 font-semibold text-accent">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Lắng đọng thân tâm</span>
            </span>
          </div>
        </div>

        {/* Two Columns Layout: Main Guide (8 cols) & Sticky Checklist (4 cols) */}
        <div className="mb-14 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="order-2 space-y-10 lg:order-1 lg:col-span-8">
            {/* Section 01: Ý nghĩa & nếp nhà */}
            <ScrollReveal variant="up" as="section" className="space-y-4">
              <div className="mb-2 flex items-center gap-2.5 border-b border-line/60 pb-2">
                <span className="ritual-detail-section-bar" aria-hidden="true" />
                <h2 className="font-display text-xl font-bold text-ink sm:text-2xl">
                  {detail.meaningTitle || "Ý nghĩa & nếp nhà"}
                </h2>
              </div>

              <div className="space-y-4 text-[16px] leading-[1.85] text-ink sm:text-[17px]">
                {detail.meaningParagraphs.length === 0 && (
                  <p className="text-sm leading-relaxed text-ink/90 sm:text-base">
                    {ritual.desc ||
                      "Nghi lễ giữ vai trò nhắc nhớ sự tĩnh tâm, tri ân và gắn kết nếp nhà tùy theo điều kiện từng gia đình."}
                  </p>
                )}
                {detail.meaningParagraphs.map((paragraph, index) => {
                  if (index === 0) {
                    const firstChar = paragraph.charAt(0);
                    const rest = paragraph.slice(1);
                    return (
                      <p key={index} className="text-justify">
                        <span className="float-left mr-3 rounded-2xl border border-accent/25 bg-accent-soft px-3 py-1 font-serif text-4xl font-bold leading-none text-accent shadow-xs sm:text-5xl">
                          {firstChar}
                        </span>
                        {rest}
                      </p>
                    );
                  }
                  return (
                    <p key={index} className="text-justify leading-relaxed">
                      {paragraph}
                    </p>
                  );
                })}
              </div>

              {detail.meaningQuote && (
                <div className="relative my-6 rounded-2xl border-l-4 border-accent bg-accent-soft/45 p-5 sm:p-6">
                  <Flower2
                    className="pointer-events-none absolute right-4 top-4 h-6 w-6 text-accent/25"
                    aria-hidden="true"
                  />
                  <blockquote className="pr-6 font-serif text-base font-semibold italic leading-relaxed text-ink sm:text-lg">
                    “{detail.meaningQuote}”
                  </blockquote>
                </div>
              )}
            </ScrollReveal>

            {/* Section 02: Lễ vật thanh tịnh */}
            <ScrollReveal variant="up" as="section" className="space-y-4">
              <div className="mb-2 flex items-center gap-2.5 border-b border-line/60 pb-2">
                <span className="ritual-detail-section-bar" aria-hidden="true" />
                <h2 className="font-display text-xl font-bold text-ink sm:text-2xl">
                  {detail.offeringsTitle || "Lễ vật thanh tịnh & Cách chuẩn bị"}
                </h2>
              </div>

              {detail.offeringAdvice && (
                <div className="flex items-start gap-3 rounded-2xl border border-accent/25 bg-surface-soft p-4">
                  <Info
                    className="mt-0.5 h-5 w-5 shrink-0 text-accent"
                    aria-hidden="true"
                  />
                  <p className="text-sm leading-relaxed text-ink">
                    {detail.offeringAdvice}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3.5 pt-2 sm:grid-cols-2">
                {detail.offerings.map((offering) => (
                  <div
                    key={offering.id}
                    className="flex items-start gap-3.5 rounded-2xl border border-line bg-surface p-4 transition-all hover:border-accent/40 hover:shadow-sm"
                  >
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl border border-accent/20 bg-accent-soft text-accent">
                      <Check className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
                    </div>
                    <div>
                      <div className="mb-1 flex flex-wrap items-center gap-2">
                        <strong className="text-sm font-bold text-ink sm:text-base">
                          {offering.name}
                        </strong>
                        {offering.subname && (
                          <span className="text-xs italic text-muted">
                            {offering.subname}
                          </span>
                        )}
                      </div>
                      <p className="text-xs leading-relaxed text-ink/80 sm:text-sm">
                        {offering.desc}
                      </p>
                    </div>
                  </div>
                ))}
                {detail.offerings.length === 0 && (
                  <p className="text-sm italic text-muted" role="status">
                    Lễ vật tùy duyên: gia đình chuẩn bị nước sạch tinh khiết,
                    đĩa hoa quả tươi và nén hương mộc theo điều kiện thực tế.
                  </p>
                )}
              </div>
            </ScrollReveal>

            {/* Section 03: Diễn trình các bước thực hành */}
            <ScrollReveal variant="up" as="section" className="space-y-5">
              <div className="mb-2 flex items-center gap-2.5 border-b border-line/60 pb-2">
                <span className="ritual-detail-section-bar" aria-hidden="true" />
                <h2 className="font-display text-xl font-bold text-ink sm:text-2xl">
                  Diễn trình các bước thực hành gợi ý
                </h2>
              </div>

              <div className="space-y-4">
                {detail.steps.map((st, idx) => (
                  <div
                    key={st.stepNumber}
                    className="flex flex-col justify-between gap-4 rounded-2xl border border-line bg-surface p-5 shadow-2xs transition-all hover:border-accent/35 sm:flex-row sm:items-start"
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-action font-serif text-sm font-bold text-white shadow-xs">
                        {idx + 1}
                      </div>
                      <div>
                        <h3 className="mb-1.5 font-display text-base font-bold text-ink sm:text-lg">
                          {st.title}
                        </h3>
                        <p className="text-[16px] leading-relaxed text-ink/85 sm:text-[17px]">
                          {st.desc}
                        </p>
                      </div>
                    </div>
                    <span className="select-none self-end font-serif text-2xl font-bold text-accent/20 sm:self-start sm:text-3xl">
                      {st.stepNumber}
                    </span>
                  </div>
                ))}
                {detail.steps.length === 0 && (
                  <p className="text-sm italic text-muted" role="status">
                    Diễn trình các bước đang được cập nhật chi tiết theo từng
                    nếp nhà.
                  </p>
                )}
              </div>
            </ScrollReveal>

            {/* Section 04: Sắc thái nếp nhà 3 miền (Lucide icons, zero emojis!) */}
            {detail.regionalDetails.length > 0 && (
              <ScrollReveal variant="up" as="section" className="space-y-4">
                <div className="mb-2 flex items-center gap-2.5 border-b border-line/60 pb-2">
                  <span className="ritual-detail-section-bar" aria-hidden="true" />
                  <h2 className="font-display text-xl font-bold text-ink sm:text-2xl">
                    Sắc thái nếp nhà 3 miền (Bắc – Trung – Nam)
                  </h2>
                </div>

                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  {detail.regionalDetails.map((item) => (
                    <div
                      key={item.region}
                      className="flex flex-col justify-between rounded-2xl border border-line bg-surface-soft p-5"
                    >
                      <div>
                        <div className="mb-2 flex items-center gap-2">
                          {renderRegionalIcon(item.region)}
                          <h3 className="font-display text-sm font-bold text-ink sm:text-base">
                            {item.region}
                          </h3>
                        </div>
                        <p className="text-xs leading-relaxed text-ink/85 sm:text-sm">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </ScrollReveal>
            )}

            {/* Section 05: An toàn PCCC */}
            <ScrollReveal
              variant="up"
              as="section"
              className="space-y-3 rounded-3xl border border-rose-500/30 bg-surface p-5 shadow-xs sm:p-6"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300 sm:text-sm">
                <Flame className="h-5 w-5 text-rose-600" aria-hidden="true" />
                <ShieldCheck
                  className="h-4 w-4 text-emerald-600"
                  aria-hidden="true"
                />
                <span>Nguyên tắc vàng an toàn PCCC tại chung cư & nhà phố</span>
              </div>
              <ul className="list-disc space-y-2 pl-5 text-xs leading-relaxed text-ink sm:text-sm">
                {(detail.fireSafetyRules.length > 0
                  ? detail.fireSafetyRules
                  : [
                      "Đặt lư hương, đèn nến trên bề mặt phẳng không bắt lửa và cách xa rèm cửa, giấy tiền, vật liệu dễ cháy.",
                      "Hạn chế đốt vàng mã trong không gian kín, chung cư; mở thoáng cửa thông gió khi thắp hương.",
                      "Luôn tắt nến, kiểm tra tàn hương và giữ thiết bị báo khói hoạt động bình thường trước khi rời nhà hoặc đi ngủ.",
                    ]
                ).map((rule, idx) => (
                  <li key={idx}>{rule}</li>
                ))}
              </ul>
              <p className="border-t border-line/60 pt-2 text-xs leading-relaxed text-muted">
                Tuân thủ quy định PCCC và giữ thiết bị báo khói hoạt động bình
                thường. Thắp tâm hương an lành, phòng ngừa rủi ro cháy nổ cho tổ
                ấm.
              </p>
            </ScrollReveal>

            {/* Section 06: Văn khấn Nôm tham khảo */}
            <ScrollReveal variant="up">
              <RitualPrayerSection
                key={`${accountId}-${ritual.id}`}
                prayers={detail.prayers}
              />
            </ScrollReveal>

            {/* Section 07: Triết lý đúc kết */}
            {detail.closingQuote && (
              <ScrollReveal variant="scale">
                <div className="rounded-3xl border border-accent/25 bg-accent-soft/45 p-6 text-center">
                  <p className="font-serif text-base font-bold italic text-ink sm:text-lg">
                    “{detail.closingQuote}”
                  </p>
                </div>
              </ScrollReveal>
            )}
          </div>

          {/* Right Sticky Sidebar: Checklist */}
          <div className="order-1 lg:order-2 lg:col-span-4">
            <div className="space-y-6 lg:sticky lg:top-24">
              <ScrollReveal variant="fade" delay={100}>
                <Card className="relative overflow-hidden rounded-3xl border border-line bg-surface p-6 shadow-sm">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-display text-lg font-bold text-ink">
                      <span>Sổ tay chuẩn bị</span>
                    </div>
                    <Badge
                      variant="outline"
                      className="border-accent/25 bg-accent-soft text-xs font-bold text-accent"
                    >
                      Tự do
                    </Badge>
                  </div>

                  <p className="mb-4 text-xs leading-relaxed text-muted">
                    Đánh dấu từng việc để theo dõi tiến độ chuẩn bị ngay trên
                    thiết bị của bạn.
                  </p>

                  {detail.checklists.length === 0 ? (
                    <p className="text-sm text-muted" role="status">
                      Hướng dẫn này chưa có checklist được lưu. Vui lòng quay
                      lại sau khi nội dung được cập nhật.
                    </p>
                  ) : (
                    <>
                      {reconciledProgress.unmatchedIds.length > 0 && (
                        <p
                          className="mb-3 rounded-xl border border-accent/25 bg-accent-soft/60 p-3 text-xs text-ink"
                          role="status"
                        >
                          Có {reconciledProgress.unmatchedIds.length} mục tiến
                          độ cũ không thể đối chiếu chắc chắn với checklist hiện
                          tại. Tiến độ cũ vẫn được giữ trên thiết bị nhưng không
                          tính vào tổng hoàn thành; hãy xem lại hoặc đặt lại
                          danh sách nếu muốn xóa.
                        </p>
                      )}

                      <div className="mb-5 space-y-2">
                        <div className="flex items-center justify-between text-xs font-semibold text-ink">
                          <span>Tiến độ thực hiện:</span>
                          <span className="font-bold tabular-nums text-accent">
                            {completedChecklistCount} /{" "}
                            {detail.checklists.length} việc (
                            {Math.round(
                              (completedChecklistCount /
                                Math.max(1, detail.checklists.length)) *
                                100,
                            )}
                            %)
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-line/70">
                          <div
                            className="h-full rounded-full bg-action transition-all duration-300"
                            style={{
                              width: `${
                                (completedChecklistCount /
                                  Math.max(1, detail.checklists.length)) *
                                100
                              }%`,
                            }}
                          />
                        </div>
                      </div>

                      {isAllChecklistDone && (
                        <div className="mb-4 flex items-center gap-2.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                          <CheckCircle2
                            className="h-5 w-5 shrink-0 text-emerald-600"
                            aria-hidden="true"
                          />
                          <span>
                            Tâm thành viên mãn! Bạn đã chuẩn bị chu toàn cho buổi
                            lễ an lành.
                          </span>
                        </div>
                      )}

                      <div className="mb-5 max-h-[380px] space-y-2.5 overflow-y-auto pr-1">
                        {detail.checklists.map((chk) => {
                          const isDone = reconciledProgress.checkedIds.includes(
                            chk.id,
                          );
                          return (
                            <label
                              key={chk.id}
                              className={`flex min-h-11 cursor-pointer select-none items-start gap-3 rounded-2xl border p-3 text-xs transition-all sm:text-sm ${
                                isDone
                                  ? "border-accent/40 bg-accent-soft/60 text-ink"
                                  : "border-line bg-surface text-ink hover:border-accent/40"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={isDone}
                                onChange={() => toggleCheck(chk.id)}
                                className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded accent-[#8b1e24]"
                              />
                              <span
                                className={`leading-relaxed ${
                                  isDone ? "line-through opacity-75" : ""
                                }`}
                              >
                                {chk.label}
                              </span>
                            </label>
                          );
                        })}
                      </div>

                      {checkedIds.length > 0 && (
                        <button
                          type="button"
                          onClick={handleResetChecklist}
                          className="flex w-full cursor-pointer items-center justify-center gap-1.5 border-t border-line/60 py-2 pt-3 text-xs font-semibold text-muted transition-colors hover:text-ink"
                        >
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Đặt lại danh sách từ đầu</span>
                        </button>
                      )}
                    </>
                  )}
                </Card>

                <div className="mt-4 space-y-2 rounded-3xl border border-line bg-surface-soft p-5 text-xs text-muted">
                  <div className="flex items-center gap-1.5 font-display text-sm font-bold text-ink">
                    <Heart className="h-4 w-4 text-accent" aria-hidden="true" />
                    <span>Lời dặn dò nếp nhà</span>
                  </div>
                  <p className="leading-relaxed">
                    Lễ cúng không cốt ở mâm cao cỗ đầy hay vàng mã xa hoa. Điều
                    quý nhất là tấc lòng hiếu kính, sự sum họp hòa thuận và
                    khoảng an trú trong lành của cả gia đình.
                  </p>
                </div>
              </ScrollReveal>
            </div>
          </div>
        </div>

        {/* Thực hành tiếp nối (wires existing App.tsx callbacks!) */}
        {(continuationCards.length > 0 ||
          onGoToExperience ||
          (onGoToRegionalExperience && regionKind)) && (
          <ScrollReveal
            variant="up"
            as="section"
            className="mb-12 border-t border-line/70 pt-8"
          >
            <div className="mb-5 flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-accent">
                  Gợi ý sau khi chuẩn bị
                </p>
                <h2 className="mt-1 font-display text-xl font-bold text-ink sm:text-2xl">
                  Thực hành tiếp nối
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-accent">
                {onGoToRegionalExperience && regionKind && (
                  <button
                    type="button"
                    onClick={() => onGoToRegionalExperience(regionKind)}
                    className="inline-flex cursor-pointer items-center gap-1 underline underline-offset-4"
                  >
                    <span>Văn hóa {ritual.region}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
                {onGoToExperience && (
                  <button
                    type="button"
                    onClick={onGoToExperience}
                    className="inline-flex cursor-pointer items-center gap-1 underline underline-offset-4"
                  >
                    <span>Khám phá trải nghiệm</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            </div>

            {continuationCards.length > 0 && (
              <div className="ritual-continuation-grid">
                {continuationCards.map((card) => (
                  <button
                    key={card.key}
                    type="button"
                    onClick={card.onClick}
                    className="ritual-continuation-card"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-accent">
                        {card.icon}
                        <span>{card.eyebrow}</span>
                      </div>
                      <h3 className="font-display text-base font-bold text-ink">
                        {card.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-muted">
                        {card.desc}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 border-t border-line pt-2.5 text-xs font-semibold text-accent">
                      <span>Mở ngay</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </ScrollReveal>
        )}

        {/* Cẩm nang nghi lễ liên quan (real data from loadRituals!) */}
        {relatedRituals.length > 0 && (
          <ScrollReveal
            variant="up"
            as="section"
            className="mb-12 border-t border-line/70 pt-8"
          >
            <div className="mb-6 flex items-center justify-between gap-3">
              <h2 className="font-display text-xl font-bold text-ink sm:text-2xl">
                Cẩm nang nghi lễ liên quan
              </h2>
              <button
                type="button"
                onClick={onBackToRitualList}
                className="flex cursor-pointer items-center gap-1 text-xs font-semibold text-accent hover:underline"
              >
                <span>Xem tất cả cẩm nang</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
              {relatedRituals.map((item) => (
                <Card
                  key={item.id}
                  onClick={() => onSelectRelatedRitual(item.id)}
                  className="group flex cursor-pointer flex-col justify-between overflow-hidden rounded-3xl border border-line bg-surface transition-all hover:border-accent/45 hover:shadow-md"
                >
                  <div>
                    {item.image ? (
                      <div className="relative h-44 w-full overflow-hidden bg-surface-soft">
                        <UnverifiedImage
                          src={item.image}
                          alt={item.title}
                          approvedByContent={item.imageApproved === true}
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                        <div className="absolute left-3 top-3">
                          <span className="rounded-full bg-black/60 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-white backdrop-blur-xs">
                            {item.occasion}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="ritual-card-fallback-media">
                        <Flower2 className="h-6 w-6 opacity-80" aria-hidden="true" />
                        <span className="text-[11px] font-semibold">
                          {item.occasion}
                        </span>
                      </div>
                    )}

                    <div className="p-5">
                      <h3 className="mb-2 font-display text-base font-bold leading-snug text-ink transition-colors group-hover:text-accent">
                        {item.title}
                      </h3>
                      <p className="line-clamp-2 text-xs leading-relaxed text-muted">
                        {item.desc}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-1 p-5 pt-0 text-xs font-semibold text-accent">
                    <span>Xem hướng dẫn</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </div>
                </Card>
              ))}
            </div>
          </ScrollReveal>
        )}
      </main>
    </div>
  );
};

export const RitualDetailScreen: React.FC<RitualDetailScreenProps> = (props) => {
  const ritualId = props.ritualId ?? "chuan-bi-ngay-ram";

  const [ritual, setRitual] = useState<RitualGuideItem | null>(null);
  const [relatedRituals, setRelatedRituals] = useState<RitualGuideItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;

    setLoading(true);
    setError(null);
    setNotFound(false);
    setRitual(null);
    setRelatedRituals([]);

    void Promise.allSettled([loadRitual(ritualId), loadRituals()])
      .then(([detailResult, listResult]) => {
        if (!active) return;

        if (detailResult.status === "rejected") {
          const cause: unknown = detailResult.reason;
          const unavailable =
            cause instanceof ApiError && cause.status === 404;
          setNotFound(unavailable);
          setError(
            unavailable
              ? "Hướng dẫn này không còn được phát hành hoặc đường dẫn không tồn tại."
              : "Chưa tải được hướng dẫn. Bạn hãy kiểm tra kết nối rồi thử lại.",
          );
          return;
        }

        const adapted = adaptRemoteRitual(detailResult.value);
        setRitual(adapted);

        if (listResult.status === "fulfilled") {
          const catalog = listResult.value.map(adaptRemoteRitual);
          setRelatedRituals(selectRelatedRituals(adapted, catalog, 3));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [ritualId, loadAttempt]);

  if (loading) {
    return (
      <div className="screen-shell">
        <main
          aria-busy="true"
          aria-label="Đang tải hướng dẫn nghi lễ"
          className="page-container max-w-6xl space-y-6 pb-20 pt-6"
        >
          <div className="h-4 w-56 animate-pulse rounded bg-surface-soft" />
          <div className="h-10 w-3/4 animate-pulse rounded-xl bg-surface-soft" />
          <div className="h-64 w-full animate-pulse rounded-3xl bg-surface-soft" />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-8">
              <div className="h-28 animate-pulse rounded-2xl bg-surface-soft" />
              <div className="h-28 animate-pulse rounded-2xl bg-surface-soft" />
            </div>
            <div className="h-72 animate-pulse rounded-3xl bg-surface-soft lg:col-span-4" />
          </div>
        </main>
      </div>
    );
  }

  if (notFound) {
    return (
      <DetailNotFound
        title={error || "Không tìm thấy hướng dẫn"}
        backLabel="Về Cẩm nang nghi lễ"
        onBack={props.onBackToRitualList}
      />
    );
  }

  if (error || !ritual) {
    return (
      <div className="screen-shell">
        <main className="page-container max-w-3xl">
          <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
            <h1 className="page-title mb-3">Chưa tải được hướng dẫn</h1>

            <p role="alert" className="text-sm leading-relaxed text-muted">
              {error || "Đã xảy ra lỗi khi tải dữ liệu."}
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              <Button
                type="button"
                onClick={() => {
                  setLoadAttempt((value) => value + 1);
                }}
              >
                Tải lại
              </Button>

              <Button
                type="button"
                variant="outline"
                onClick={props.onBackToRitualList}
              >
                Về danh sách hướng dẫn
              </Button>
            </div>
          </section>
        </main>
      </div>
    );
  }

  if (!ritual.detail) {
    return (
      <DetailNotFound
        title="Hướng dẫn này chưa có nội dung chi tiết"
        backLabel="Về Cẩm nang nghi lễ"
        onBack={props.onBackToRitualList}
      />
    );
  }

  return (
    <RitualDetailContent
      {...props}
      ritualId={ritualId}
      ritual={ritual}
      relatedRituals={relatedRituals}
      key={`${ritualId}-${ritual.id}-${props.currentUserEmail || "guest"}`}
    />
  );
};

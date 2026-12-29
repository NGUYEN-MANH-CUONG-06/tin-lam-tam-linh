import type { ContentMetadata } from "./contentMetadata";
import type { RemoteContentItem } from "./contentService";

export type RitualOccasionKey =
  | "all"
  | "Rằm"
  | "Mùng một"
  | "Tết Nguyên Đán"
  | "Dịp gia đình"
  | "Động thổ";

export type RitualRegionKey =
  | "all"
  | "Bắc Bộ"
  | "Trung Bộ"
  | "Nam Bộ"
  | "Thích ứng đa vùng";

export interface RitualChecklistItem {
  id: string;
  label: string;
  completed?: boolean;
}

export interface RitualOfferingItem {
  id: string;
  name: string;
  subname?: string;
  desc: string;
  isCustomizable?: boolean;
}

export interface RitualStep {
  stepNumber: string;
  title: string;
  desc: string;
}

export interface RitualRegionalDetail {
  region: string;
  desc: string;
}

export interface RitualPrayer {
  id: string;
  preview?: boolean;
  title: string;
  kind: "Văn khấn" | "Văn khấn nôm";
  applicableTo: string;
  paragraphs: string[];
  usageNote?: string;
  metadata: ContentMetadata;
}

export interface RitualDetailContent {
  fullTitle: string;
  subtitle: string;
  heroImage: string;
  heroImageApproved?: boolean;
  heroCaption: string;
  heroArtCredit: string;
  heroSourceUrl?: string;
  heroRightsBasis?: string;
  meaningTitle: string;
  meaningParagraphs: string[];
  meaningQuote: string;
  checklists: RitualChecklistItem[];
  safetyTip: string;
  offeringsTitle?: string;
  offeringAdvice: string;
  offerings: RitualOfferingItem[];
  steps: RitualStep[];
  regionalDetails: RitualRegionalDetail[];
  fireSafetyRules: string[];
  closingQuote: string;
  prayers?: RitualPrayer[];
}

export interface RitualGuideItem {
  id: string;
  preview?: boolean;
  title: string;
  badge?: string;
  badgeType?: "featured" | "occasion" | "family";
  subBadgeOccasion?: string;
  tagOnImage: string;
  stepsCount: string;
  timeEstimate: string;
  desc: string;
  image: string;
  imageApproved?: boolean;
  tagPill: string;
  actionText: string;
  occasion: RitualOccasionKey;
  region: RitualRegionKey;
  detail?: RitualDetailContent;
  metadata?: ContentMetadata;
}

const asText = (value: unknown): string =>
  typeof value === "string" ? value.trim() : "";

const asRecord = (value: unknown): Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};

const asArray = (value: unknown): unknown[] => Array.isArray(value) ? value : [];

export function adaptRemoteRitual(item: RemoteContentItem): RitualGuideItem {
  const id = asText(item.slug) || item.id;
  const detail = asRecord(item.detail);
  const imageMetadata = asRecord(item.imageMetadata);
  const review = asRecord(item.reviewMetadata);
  const provenance = asRecord(item.contentProvenance);
  const contentType = asText(provenance.contentType) as ContentMetadata["contentType"];
  const reviewComplete = item.verified === true
    && review.rightsConfirmed === true
    && Boolean(asText(review.reviewedBy) && asText(review.reviewedOn))
    && (contentType === "GROUP_AUTHORED" || Boolean(asText(review.sourceLocator)));

  const offerings = asArray(item.offerings).map((value, index) => {
    const offering = asRecord(value);
    return {
      id: asText(offering.id) || `offering-${index + 1}`,
      name: asText(offering.name),
      subname: asText(offering.quantity),
      desc: asText(offering.desc),
    };
  }).filter((offering) => offering.name);
  const checklists = asArray(item.checklists).map((value, index) => {
    const checklist = asRecord(value);
    return { id: asText(checklist.id) || `checklist-${index + 1}`, label: asText(checklist.label) };
  }).filter((checklist) => checklist.label);
  const steps = asArray(item.steps).map((value, index) => {
    const step = asRecord(value);
    return { stepNumber: asText(step.stepNumber) || String(index + 1), title: asText(step.title), desc: asText(step.desc) };
  }).filter((step) => step.title && step.desc);
  const prayers: RitualPrayer[] = asArray(item.prayers).map((value, index) => {
    const prayer = asRecord(value);
    const prayerTitle = asText(prayer.title);
    const content = asText(prayer.content);
    const paragraphs = content.split(/\r?\n+/).map((line) => line.trim()).filter(Boolean);
    const prayerSource = asText(prayer.source);
    const prayerReview = asRecord(prayer.reviewMetadata);
    const prayerUsageRights = asText(prayerReview.usageRights);
    const prayerLocator = asText(prayerReview.sourceLocator);
    const prayerReviewedBy = asText(prayerReview.reviewedBy);
    const prayerReviewedOn = asText(prayerReview.reviewedOn);
    const prayerApproved = prayer.verified === true
      && prayerReview.rightsConfirmed === true
      && Boolean(prayerReviewedBy && prayerReviewedOn)
      && ["confirmed", "public-domain"].includes(prayerUsageRights)
      && Boolean(prayerSource && prayerLocator);
    const prayerUsageStatus: NonNullable<ContentMetadata["usageRights"]>["status"] =
      ["confirmed", "public-domain", "permission-required"].includes(prayerUsageRights)
        ? (prayerUsageRights as NonNullable<ContentMetadata["usageRights"]>["status"])
        : "unknown";
    const prayerKind: RitualPrayer["kind"] =
      asText(prayer.kind) === "Văn khấn nôm" ? "Văn khấn nôm" : "Văn khấn";
    const prayerMetadata: ContentMetadata = {
      contentKind: "editorial",
      editorialStatus: prayerApproved ? "approved" : "in-review",
      quotationVerified: prayerApproved,
      reviewedBy: prayerApproved ? prayerReviewedBy : undefined,
      reviewedOn: prayerApproved ? prayerReviewedOn : undefined,
      usageRights: prayerApproved ? {
        status: prayerUsageStatus,
        note: asText(prayerReview.reviewNote),
      } : undefined,
      sources: prayerSource ? [{
        id: `${id}-prayer-${index + 1}-source`,
        title: prayerSource,
        ...(prayerSource.startsWith("https://") ? { url: prayerSource } : { bibliographicReference: prayerSource }),
        ...(prayerLocator ? { locator: prayerLocator } : {}),
      }] : [],
      editorialNote: asText(prayerReview.reviewNote),
    };
    return {
      id: asText(prayer.id) || `prayer-${index + 1}`,
      preview: prayer.preview === true,
      title: prayerTitle,
      kind: prayerKind,
      applicableTo: asText(prayer.applicableTo) || asText(item.occasion),
      paragraphs,
      usageNote: asText(prayerReview.reviewNote) || undefined,
      metadata: prayerMetadata,
    };
  }).filter((prayer) => prayer.title && prayer.paragraphs.length > 0);

  const rawRegion = asText(item.region);
  const normalizedRegion = rawRegion === "Toàn quốc" ? "Thích ứng đa vùng" : rawRegion;
  const region: RitualRegionKey = ["Bắc Bộ", "Trung Bộ", "Nam Bộ", "Thích ứng đa vùng"].includes(normalizedRegion)
    ? (normalizedRegion as RitualRegionKey)
    : "Thích ứng đa vùng";
  const occasionValue = asText(item.occasion);
  const occasion: RitualOccasionKey = (
    ["Rằm", "Mùng một", "Tết Nguyên Đán", "Dịp gia đình", "Động thổ"].includes(occasionValue)
      ? occasionValue
      : occasionValue || "Dịp gia đình"
  ) as RitualOccasionKey;
  const imageApproved = imageMetadata.approved === true;
  const image = imageApproved ? asText(item.imageUrl) || asText(item.image) : "";
  const title = asText(item.title);
  const hasDetail = Object.keys(detail).length > 0
    || checklists.length > 0 || steps.length > 0 || offerings.length > 0 || prayers.length > 0;
  const metadata: ContentMetadata = {
    contentKind: "editorial",
    editorialStatus: reviewComplete ? "published" : "in-review",
    quotationVerified: false,
    contentType,
    contentAuthor: asText(provenance.authorOrOrganization) || undefined,
    contentRightsBasis: asText(provenance.contentRightsBasis) || undefined,
    scope: asText(provenance.scope) || undefined,
    reviewedBy: reviewComplete ? asText(review.reviewedBy) : undefined,
    reviewedOn: reviewComplete ? asText(review.reviewedOn) : undefined,
    usageRights: reviewComplete ? {
      status: asText(review.usageRights) as NonNullable<ContentMetadata["usageRights"]>["status"],
      note: asText(review.reviewNote),
    } : undefined,
    sources: asText(item.source) ? [{
      id: `${id}-source`,
      title: asText(item.source),
      ...(asText(item.source).startsWith("https://") ? { url: asText(item.source) } : {}),
      ...(asText(review.sourceLocator) ? { locator: asText(review.sourceLocator) } : {}),
    }] : [],
    editorialNote: asText(review.reviewNote),
  };

  return {
    id,
    title,
    preview: item.preview === true,
    subBadgeOccasion: occasion === "all" ? "" : occasion,
    tagOnImage: region === "all" ? "" : region,
    stepsCount: steps.length ? `${steps.length} bước` : "",
    timeEstimate: asText(item.timeEstimate),
    desc: asText(item.desc),
    image,
    imageApproved,
    tagPill: "",
    actionText: "Xem hướng dẫn",
    occasion,
    region,
    metadata,
    detail: hasDetail ? {
      fullTitle: asText(detail.fullTitle) || title,
      subtitle: asText(detail.subtitle),
      heroImage: image,
      heroImageApproved: imageApproved,
      heroCaption: asText(imageMetadata.imageCaption),
      heroArtCredit: asText(imageMetadata.imageCredit),
      heroSourceUrl: asText(imageMetadata.imageSource) || undefined,
      heroRightsBasis: asText(imageMetadata.imageRightsBasis) || undefined,
      meaningTitle: asText(detail.meaningTitle),
      meaningParagraphs: asArray(detail.meaningParagraphs).map(asText).filter(Boolean),
      meaningQuote: asText(detail.meaningQuote),
      checklists,
      safetyTip: asText(detail.safetyTip),
      offeringsTitle: asText(detail.offeringsTitle) || undefined,
      offeringAdvice: asText(detail.offeringAdvice),
      offerings,
      steps,
      regionalDetails: asArray(detail.regionalDetails).map((value) => {
        const regional = asRecord(value);
        return { region: asText(regional.region), desc: asText(regional.desc) };
      }).filter((regional) => regional.region && regional.desc),
      fireSafetyRules: asArray(detail.fireSafetyRules).map(asText).filter(Boolean),
      closingQuote: asText(detail.closingQuote),
      prayers,
    } : undefined,
  };
}


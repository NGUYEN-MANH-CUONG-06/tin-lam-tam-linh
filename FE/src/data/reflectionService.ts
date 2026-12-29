import { apiRequest } from "../lib/api";
import type { RegionType, TopicType } from "./xinXamData";
import { trackProductEvent } from "./productAnalytics";
import type { SavedWishItem, SavedXinXamItem } from "../screens/AccountScreen";
import type { ContentMetadata } from "./contentMetadata";
import {
  getXinKeoOutcomeCatalog,
  type XinKeoOutcomeCatalogItem,
} from "./xinKeoOutcomeCatalog";

export type { XinKeoOutcomeCatalogItem };

export interface SourcedProverb {
  id: string;
  content: string;
  meaning: string;
  category: string;
  source: { name: string; url: string; license: string };
  verified: boolean;
}

export function loadSavedXam(): Promise<SavedXinXamItem[]> {
  return apiRequest<{ items: SavedXinXamItem[] }>("/reflections/xin-xam").then((result) => result.items);
}

export function saveXam(result: {
  drawId?: string;
  resultToken?: string;
  stickNumber: string;
  topic: string;
  region: string;
  category?: string;
  fortuneType?: string;
  sealText?: string;
  source?: string;
  verified?: boolean;
  quote: string;
}): Promise<SavedXinXamItem> {
  return apiRequest<SavedXinXamItem>("/reflections/xin-xam", {
    method: "POST",
    body: JSON.stringify({
      drawId: result.drawId?.startsWith("guest:") ? undefined : result.drawId,
      resultToken: result.resultToken,
      stickNumber: result.stickNumber,
      xamType: result.topic,
      region: result.region,
      category: result.category || result.topic,
      fortuneType: result.fortuneType || result.sealText,
      quote: result.quote,
    }),
  });
}

export interface XinXamDrawResponse extends SavedXinXamItem {
  active: boolean;
  xamType: string;
  editorialStatus?: string;
  editorialMetadata?: {
    systemId?: string;
    contentType?: string;
    authoringMethod?: string;
    contentVersion?: string;
    reviewStatus?: string;
    humanApproved?: boolean;
  };
  classification: string;
  rank: "Thượng Xăm" | "Trung Xăm" | "Hạ Xăm";
  classificationGroup: "CAT" | "NEUTRAL" | "CAUTION";
  poem: string | null;
  originalContent: {
    poem: string | null;
    meaning: string;
    advice: string;
    metadata: ContentMetadata;
  };
  aiExplanation: {
    content: string;
    metadata: ContentMetadata;
  } | null;
  meaning: string;
  advice: string;
  disclaimer: string;
  interpretation: {
    summary: string;
    recommendation: string;
    warning: string;
  };
  proverb: SourcedProverb | null;
}

export interface XinXamAvailability {
  region: string;
  topic: string;
  count: number;
  available: boolean;
}

export interface XinXamOptions {
  topics: string[];
  regions: string[];
  defaultRegion: string;
}

export function loadXinXamOptions(): Promise<XinXamOptions> {
  return apiRequest<XinXamOptions>("/xam/options");
}

export function loadXinXamAvailability(
  region: string,
  topic: string,
  options: { signal?: AbortSignal } = {},
): Promise<XinXamAvailability> {
  const params = new URLSearchParams({
    region,
    topic,
  });

  const endpoint = "/xam/availability";
  return apiRequest<XinXamAvailability>(
    `${endpoint}?${params.toString()}`,
    {
      signal: options.signal,
    },
  );
}

export function drawXinXam(
  region: string,
  topic: string,
  question?: string,
  options: { signal?: AbortSignal } = {},
): Promise<XinXamDrawResponse> {
  return apiRequest<XinXamDrawResponse>("/xam/draw", {
    method: "POST",
    body: JSON.stringify({
      region,
      topic,
      question,
    }),
    signal: options.signal,
  }).then((result) => {
    trackProductEvent("xam_draw_completed");
    return result;
  });
}

export function updateSavedXam(id: string, starred: boolean) {
  return apiRequest<SavedXinXamItem>(`/reflections/xin-xam/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ starred }),
  });
}

export function deleteSavedXam(id: string) {
  return apiRequest(`/reflections/xin-xam/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function loadSavedWishes(): Promise<SavedWishItem[]> {
  return apiRequest<{ items: SavedWishItem[] }>("/wishes").then((result) => result.items);
}

export function saveWish(
  content: string,
  category: string,
  requestId: string = crypto.randomUUID(),
  signal?: AbortSignal,
): Promise<SavedWishItem> {
  return apiRequest<SavedWishItem>("/wishes", {
    method: "POST",
    signal,
    body: JSON.stringify({
      content,
      category,
      requestId,
    }),
  });
}

export function updateSavedWish(id: string, starred: boolean) {
  return apiRequest<SavedWishItem>(`/wishes/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify({ starred }),
  });
}

export function deleteSavedWish(id: string) {
  return apiRequest(`/wishes/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export interface XinKeoCast {
  id: string;
  throwNumber: number;
  type: "nhat-am-nhat-duong" | "nhi-duong" | "nhi-am";
  piece1: "am" | "duong";
  piece2: "am" | "duong";
  proverb: SourcedProverb | null;
  resultToken?: string;
  title: string;
  subTitle: string;
  statusLabel: string;
  meaning: string;
  guidance: string;
  guidanceBasis?: "OUTCOME" | "TOPIC";
  aiExplanation?: unknown;
}

export function loadXinKeoOutcomeCatalog(): Promise<XinKeoOutcomeCatalogItem[]> {
  return Promise.resolve(getXinKeoOutcomeCatalog());
}

export interface XinKeoSession {
  id: string;
  question: string;
  drawId: string | null;
  finalResult?: string | null;
  createdAt?: string;
  throws: XinKeoCast[];
}

export function loadXinKeoSessions(): Promise<XinKeoSession[]> {
  return apiRequest<{ items: XinKeoSession[] }>(
    "/reflections/xin-keo/sessions",
  ).then((result) => (Array.isArray(result?.items) ? result.items : []));
}

export function loadXinKeoSession(
  sessionId: string,
): Promise<XinKeoSession> {
  return apiRequest<XinKeoSession>(
    `/reflections/xin-keo/sessions/${encodeURIComponent(sessionId)}`,
  );
}

export function createXinKeoSession(question: string, drawId?: string): Promise<{ id: string }> {
  return apiRequest<{ id: string }>("/reflections/xin-keo/sessions", {
    method: "POST",
    body: JSON.stringify({ question, drawId }),
  });
}

export function castXinKeo(
  sessionId: string,
  requestId: string
): Promise<XinKeoCast> {
  return apiRequest<XinKeoCast>(
    `/reflections/xin-keo/sessions/${encodeURIComponent(sessionId)}/throws`,
    {
      method: "POST",
      body: JSON.stringify({ requestId }),
    }
  );
}

export function loadReflectionProverb(context: "XAM" | "KEO"): Promise<SourcedProverb> {
  return apiRequest<SourcedProverb>(`/content/reflection-proverb?context=${context}`);
}

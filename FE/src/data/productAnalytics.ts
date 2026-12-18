import { apiRequest, getSessionGeneration } from "../lib/api";

const CONSENT_KEY = "tltl-analytics-consent";
const ANONYMOUS_ID_KEY = "tltl-analytics-anonymous-id";
const ATTRIBUTION_KEY = "tltl-analytics-source";

const CHANGE = "tltl-analytics-change";
let owner: { id: string; generation: number } | undefined;
const blocked = new Set<string>();

function activeId() {
  return owner && owner.generation === getSessionGeneration() ? owner.id : undefined;
}

function notify() {
  window.dispatchEvent(new Event(CHANGE));
}

export function bindAnalyticsAccount(id?: string) {
  owner = id?.trim() ? { id: id.trim(), generation: getSessionGeneration() } : undefined;
  // Device-wide values cannot establish who agreed to measurement.
  for (const key of [CONSENT_KEY, ANONYMOUS_ID_KEY, ATTRIBUTION_KEY]) {
    try { localStorage.removeItem(key); } catch { /* Never read legacy keys. */ }
  }
  notify();
}

export function subscribeAnalytics(listener: () => void) {
  window.addEventListener(CHANGE, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(CHANGE, listener);
    window.removeEventListener("storage", listener);
  };
}

type ProductEvent =
  | "app_open"
  | "signup_completed"
  | "mood_checkin_completed"
  | "xam_draw_completed"
  | "culture_article_saved"
  | "ritual_checklist_completed"
  | "share_link_copied"
  | "membership_interest_registered";

function readOrCreateId(key: string): string | null {
  try {
    const current = localStorage.getItem(key);
    if (current && /^[0-9a-f-]{36}$/i.test(current)) return current;
    const next = crypto.randomUUID();
    localStorage.setItem(key, next);
    return next;
  } catch {
    return null;
  }
}

function campaignSource(key: string): "campus_qr" | "organic_social" | "direct" {
  try {
    const existing = localStorage.getItem(key);
    if (existing === "campus_qr" || existing === "organic_social" || existing === "direct") return existing;
    const query = new URLSearchParams(window.location.search);
    const source = query.get("utm_source")?.toLowerCase();
    const selected = source === "campus_qr" ? "campus_qr" : source === "tiktok" || source === "instagram" || source === "threads" ? "organic_social" : "direct";
    localStorage.setItem(key, selected);
    return selected;
  } catch {
    return "direct";
  }
}

export function setProductAnalyticsConsent(consented: boolean): boolean {
  const id = activeId();
  if (!id) return false;
  blocked.add(id);
  const key = CONSENT_KEY + ":" + id;
  try {
    if (consented) {
      localStorage.setItem(key, "granted");
      if (localStorage.getItem(key) !== "granted") return false;
    } else {
      localStorage.removeItem(key);
      localStorage.removeItem(ANONYMOUS_ID_KEY + ":" + id);
      localStorage.removeItem(ATTRIBUTION_KEY + ":" + id);
    }
    blocked.delete(id);
    return true;
  } catch {
    return false;
  } finally {
    notify();
  }
}

export function hasProductAnalyticsConsent() {
  const id = activeId();
  if (!id || blocked.has(id)) return false;
  try {
    return localStorage.getItem(CONSENT_KEY + ":" + id) === "granted";
  } catch {
    return false;
  }
}

export function trackProductEvent(eventName: ProductEvent) {
  const id = activeId();
  if (!id || !hasProductAnalyticsConsent()) return;
  const anonymousId = readOrCreateId(ANONYMOUS_ID_KEY + ":" + id);
  if (!anonymousId) return;

  void apiRequest("/analytics/events", {
    method: "POST",
    body: JSON.stringify({
      clientEventId: crypto.randomUUID(),
      anonymousId,
      eventName,
      campaignSource: campaignSource(ATTRIBUTION_KEY + ":" + id),
    }),
  }).catch(() => undefined);
}

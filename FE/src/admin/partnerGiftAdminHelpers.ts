export interface PartnerGiftRow {
  id: string;
  name: string;
  description: string;
  partner_name: string;
  purchase_url: string;
  active: boolean;
  version: number;
  created_at?: string;
  updated_at?: string;
}

export interface PartnerGiftFormValues {
  name: string;
  description: string;
  partner_name: string;
  purchase_url: string;
  active: boolean;
}

export type PartnerGiftVisibilityFilter = "ALL" | "ACTIVE" | "HIDDEN";

export const GIFT_NAME_MIN = 3;
export const GIFT_NAME_MAX = 200;
export const GIFT_PARTNER_MIN = 2;
export const GIFT_PARTNER_MAX = 200;
export const GIFT_DESC_MIN = 30;
export const GIFT_DESC_MAX = 5000;
export const GIFT_URL_MAX = 2000;

export function parsePartnerHttpsUrl(rawUrl: string): {
  valid: boolean;
  hostname: string;
  normalized: string;
} {
  const normalized = String(rawUrl || "").trim();
  if (!normalized || normalized.length > GIFT_URL_MAX) {
    return { valid: false, hostname: "", normalized };
  }
  try {
    const parsed = new URL(normalized);
    if (
      parsed.protocol !== "https:" ||
      parsed.username ||
      parsed.password ||
      parsed.port ||
      !parsed.hostname
    ) {
      return { valid: false, hostname: "", normalized };
    }
    return { valid: true, hostname: parsed.hostname, normalized };
  } catch {
    return { valid: false, hostname: "", normalized };
  }
}

export function validatePartnerGiftForm(form: PartnerGiftFormValues): {
  valid: boolean;
  error: string;
  hostname: string;
  descLength: number;
  descRemaining: number;
} {
  const name = String(form.name || "").trim();
  const partnerName = String(form.partner_name || "").trim();
  const description = String(form.description || "").trim();
  const descLength = description.length;
  const descRemaining = Math.max(0, GIFT_DESC_MIN - descLength);
  const urlCheck = parsePartnerHttpsUrl(form.purchase_url);

  if (name.length < GIFT_NAME_MIN || name.length > GIFT_NAME_MAX) {
    return {
      valid: false,
      error: `Tên hộp quà cần từ ${GIFT_NAME_MIN} đến ${GIFT_NAME_MAX} ký tự.`,
      hostname: urlCheck.hostname,
      descLength,
      descRemaining,
    };
  }
  if (
    partnerName.length < GIFT_PARTNER_MIN ||
    partnerName.length > GIFT_PARTNER_MAX
  ) {
    return {
      valid: false,
      error: `Tên đối tác cung cấp cần từ ${GIFT_PARTNER_MIN} đến ${GIFT_PARTNER_MAX} ký tự.`,
      hostname: urlCheck.hostname,
      descLength,
      descRemaining,
    };
  }
  if (descLength < GIFT_DESC_MIN || descLength > GIFT_DESC_MAX) {
    return {
      valid: false,
      error: `Mô tả sản phẩm cần từ ${GIFT_DESC_MIN} đến ${GIFT_DESC_MAX.toLocaleString("vi-VN")} ký tự.`,
      hostname: urlCheck.hostname,
      descLength,
      descRemaining,
    };
  }
  if (!urlCheck.valid) {
    return {
      valid: false,
      error: "Nhập liên kết HTTPS hợp lệ của đối tác.",
      hostname: "",
      descLength,
      descRemaining,
    };
  }

  return {
    valid: true,
    error: "",
    hostname: urlCheck.hostname,
    descLength,
    descRemaining,
  };
}

export function summarizePartnerGifts(items: PartnerGiftRow[]): {
  visibleCount: number;
  activeCount: number;
  hiddenCount: number;
  uniquePartnerCount: number;
} {
  let activeCount = 0;
  let hiddenCount = 0;
  const partners = new Set<string>();

  for (const item of items) {
    if (item.active) activeCount += 1;
    else hiddenCount += 1;
    const normalizedPartner = String(item.partner_name || "")
      .trim()
      .toLowerCase();
    if (normalizedPartner) {
      partners.add(normalizedPartner);
    }
  }

  return {
    visibleCount: items.length,
    activeCount,
    hiddenCount,
    uniquePartnerCount: partners.size,
  };
}

export function filterPartnerGifts<T extends PartnerGiftRow>(
  items: T[],
  filter: PartnerGiftVisibilityFilter,
  keyword: string,
): T[] {
  const q = String(keyword || "").trim().toLowerCase();
  return items.filter((item) => {
    if (filter === "ACTIVE" && !item.active) return false;
    if (filter === "HIDDEN" && item.active) return false;
    if (!q) return true;
    const haystack = [
      item.name,
      item.partner_name,
      item.description,
      item.purchase_url,
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function formatPartnerGiftResultRange(
  page: number,
  pageSize: number,
  total: number,
  visibleCount: number,
): string {
  if (total <= 0 || visibleCount <= 0) return "0 hộp quà";
  const safePage = Math.max(1, page);
  const safePageSize = Math.max(1, pageSize);
  const start = (safePage - 1) * safePageSize + 1;
  const end = Math.min(total, start + visibleCount - 1);
  return `Hiển thị ${start.toLocaleString("vi-VN")}–${end.toLocaleString("vi-VN")} / ${total.toLocaleString("vi-VN")} hộp quà`;
}

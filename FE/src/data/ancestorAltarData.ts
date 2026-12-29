export const ANCESTOR_TRIBUTE_CATEGORY = "Tri ân gia tiên";

export interface AltarSuggestion {
  label: string;
  text: string;
}

export const ANCESTOR_TRIBUTE_SUGGESTIONS: ReadonlyArray<AltarSuggestion> = [
  {
    label: "Nhớ ông bà",
    text: "Con kính nhớ công ơn dưỡng dục sinh thành của ông bà tổ tiên. Nguyện sống trọn đạo, gìn giữ nếp nhà thảo thơm.",
  },
  {
    label: "Gia đình bình an",
    text: "Con thành tâm tưởng nhớ cội nguồn, mong gia đạo thuận hòa, trong ấm ngoài êm, cha mẹ mạnh khỏe, cháu con an vui.",
  },
  {
    label: "Một lời cảm ơn",
    text: "Hôm nay lòng con lắng lại, thành tâm gửi nén tâm nhang tri ân cội nguồn đã cho con hình hài và cuộc sống hôm nay.",
  },
  {
    label: "Công việc & Vững bước",
    text: "Con nhớ về gia phong và lời răn dạy của tiền nhân, tự nhắc mình giữ tâm bền chí, làm việc ngay thẳng và vững vàng trước thử thách.",
  },
];

export interface AltarDisplayPrayer {
  id: string;
  content: string;
  offeringLabel: string;
  timeLabel: string;
  persisted: boolean;
}

export interface SavedAltarWish {
  id: string;
  category: string;
  content: string;
  date?: string;
  createdAt?: number;
}

export function formatAltarOfferingSummary(
  codes: ReadonlyArray<string>,
  nameByCode: Record<string, string>,
): string {
  const names = codes
    .map((code) => nameByCode[code])
    .filter((name): name is string => Boolean(name && name.trim()));
  if (names.length === 0) {
    return "Nén tâm hương thanh tịnh";
  }
  return names.join(", ");
}

export function formatAltarShareText(input: {
  content: string;
  offeringLabel: string;
}): string {
  const cleanContent = input.content.trim();
  const offering = input.offeringLabel.trim() || "Nén tâm hương thanh tịnh";
  return [
    "Lời tri ân gia tiên",
    `Dâng kính: ${offering}`,
    "",
    `“${cleanContent}”`,
    "",
    "Nguồn: Tin Lắm Tâm Linh — Không gian gia tiên.",
  ].join("\n");
}

export function mergeRecentAltarPrayers(
  sessionPrayers: ReadonlyArray<AltarDisplayPrayer>,
  savedWishes: ReadonlyArray<SavedAltarWish> = [],
  limit = 5,
): AltarDisplayPrayer[] {
  const safeLimit = Number.isFinite(limit) && limit > 0 ? Math.trunc(limit) : 5;
  const result: AltarDisplayPrayer[] = [];
  const seenIds = new Set<string>();
  const seenContents = new Set<string>();

  for (const item of sessionPrayers) {
    const key = item.content.trim();
    if (!key) continue;
    if (seenIds.has(item.id) || seenContents.has(key)) continue;
    seenIds.add(item.id);
    seenContents.add(key);
    result.push(item);
    if (result.length >= safeLimit) return result;
  }

  const filteredSaved = savedWishes
    .filter((wish) => wish.category === ANCESTOR_TRIBUTE_CATEGORY)
    .slice()
    .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));

  for (const wish of filteredSaved) {
    const key = wish.content.trim();
    if (!key) continue;
    if (seenIds.has(wish.id) || seenContents.has(key)) continue;
    seenIds.add(wish.id);
    seenContents.add(key);
    const timeLabel =
      wish.date?.trim() ||
      (wish.createdAt
        ? new Intl.DateTimeFormat("vi-VN", {
            timeZone: "Asia/Ho_Chi_Minh",
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
          }).format(new Date(wish.createdAt))
        : "Đã lưu");
    result.push({
      id: wish.id,
      content: key,
      offeringLabel: "Đã lưu trong tài khoản",
      timeLabel,
      persisted: true,
    });
    if (result.length >= safeLimit) return result;
  }

  return result;
}

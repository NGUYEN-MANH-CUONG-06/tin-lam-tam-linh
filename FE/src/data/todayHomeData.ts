import { getReliableLunarDate } from "./calendarData";
import type { RemoteContentItem } from "./contentService";
import { canShowArticleImage, toCultureArticle } from "./cultureAdapter";
import { adaptRemoteRitual } from "./ritualData";
import type { UpcomingReminder } from "./reminderData";
import type { Anniversary } from "../lib/memorialForm";

export type DayDeityNature = "Hoàng đạo" | "Hắc đạo";

export interface DayDeityGuidance {
  name: string;
  nature: DayDeityNature;
  summary: string;
}

export const DAY_DEITY_GUIDANCE: Record<string, { nature: DayDeityNature; summary: string }> = {
  "Thanh Long": {
    nature: "Hoàng đạo",
    summary:
      "Ngày cát lành theo quan niệm xưa, gợi mở tinh thần rộng mở, thuận lợi để khởi đầu dự định tốt và gắn kết gia đình.",
  },
  "Minh Đường": {
    nature: "Hoàng đạo",
    summary:
      "Biểu trưng cho ánh sáng minh triết, nhắc con người giữ lòng ngay thẳng, rõ ràng trong giao tiếp và công việc.",
  },
  "Thiên Hình": {
    nature: "Hắc đạo",
    summary:
      "Nhắc nhở tiết chế nóng nảy, cân nhắc kỹ quy tắc và tránh tranh luận vội vàng để giữ sự bình an.",
  },
  "Chu Tước": {
    nature: "Hắc đạo",
    summary:
      "Thường gắn với lời ăn tiếng nói; nếp xưa khuyên lắng nghe nhiều hơn, giữ lời dịu nhẹ và tránh hiểu lầm.",
  },
  "Kim Quỹ": {
    nature: "Hoàng đạo",
    summary:
      "Tượng trưng cho sự tích lũy và chắt chiu, hợp để sắp xếp tài chính, gìn giữ nếp nhà và chăm chút việc lâu dài.",
  },
  "Bảo Quang": {
    nature: "Hoàng đạo",
    summary:
      "Gợi ý giữ tâm sáng, chia sẻ điều thiện lành và dành thời gian cho học hỏi, tri ân hoặc thực hành tĩnh tâm.",
  },
  "Bạch Hổ": {
    nature: "Hắc đạo",
    summary:
      "Quan niệm dân gian khuyên thận trọng khi đi xa, chăm sóc sức khỏe thể chất và giữ nhịp sinh hoạt điều độ.",
  },
  "Ngọc Đường": {
    nature: "Hoàng đạo",
    summary:
      "Gắn với sự thanh nhã và hòa hợp, thích hợp cho việc đọc sách, sum họp thân tình và hoàn thiện những việc còn dang dở.",
  },
  "Thiên Lao": {
    nature: "Hắc đạo",
    summary:
      "Khuyên giữ tâm thế chậm rãi, tránh vướng vào việc rối rắm hoặc quyết định khi thông tin chưa đầy đủ.",
  },
  "Huyền Vũ": {
    nature: "Hắc đạo",
    summary:
      "Theo nếp nghĩ xưa, ngày này nên hướng nội, điềm tĩnh lắng nghe và cẩn trọng lời ăn tiếng nói để giữ trọn sự hòa nhã.",
  },
  "Tư Mệnh": {
    nature: "Hoàng đạo",
    summary:
      "Gợi nhắc sự chăm lo, vun đắp phúc lành và dành sự quan tâm chân thành cho người thân cũng như chính bản thân.",
  },
  "Câu Trần": {
    nature: "Hắc đạo",
    summary:
      "Tượng trưng cho sự chững lại cần thiết; nên rà soát kỹ từng bước nhỏ, ưu tiên ổn định hơn là vội mở rộng.",
  },
};

export function getDayDeityGuidance(deity: string | null): DayDeityGuidance {
  if (deity && Object.prototype.hasOwnProperty.call(DAY_DEITY_GUIDANCE, deity)) {
    return { name: deity, ...DAY_DEITY_GUIDANCE[deity] };
  }
  return {
    name: deity || "Bình an",
    nature: "Hoàng đạo",
    summary:
      "Quan niệm thần trực ngày cổ truyền nhắc nhở con người điều hòa nhịp sống và hướng về sự an ổn nội tâm.",
  };
}

export function buildMemorialUpcomingReminders(
  rows: Anniversary[],
  nowMs = Date.now(),
  maxDays = 60,
): UpcomingReminder[] {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const todayVn = Math.floor((nowMs + 7 * 3600000) / 86400000);
  const result: UpcomingReminder[] = [];
  for (const row of rows) {
    const dateStr = row?.upcoming?.date;
    if (!row?.id || !dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;
    const stamp = Date.parse(`${dateStr}T00:00:00Z`);
    if (!Number.isFinite(stamp) || new Date(stamp).toISOString().slice(0, 10) !== dateStr) continue;
    const daysAway = Math.round(stamp / 86400000 - todayVn);
    if (daysAway < 0 || daysAway > maxDays) continue;
    const label = row.relationship?.trim()
      ? `${row.fullName.trim()} (${row.relationship.trim()})`
      : row.fullName.trim();
    result.push({
      id: `memorial:${row.id}`,
      title: `Ngày giỗ — ${label}`,
      date: new Date(`${dateStr}T12:00:00`),
      daysAway,
      kind: "memorial",
    });
  }
  return result;
}

export function inferReminderKind(item: UpcomingReminder): "lunar" | "note" | "memorial" {
  if (item.kind) return item.kind;
  if (item.id.startsWith("memorial:")) return "memorial";
  if (item.id.startsWith("note:")) return "note";
  return "lunar";
}

export function mergeHomeReminders(
  lunarAndNotes: UpcomingReminder[],
  memorials: UpcomingReminder[],
  maxDays = 7,
): UpcomingReminder[] {
  const seen = new Set<string>();
  const merged: UpcomingReminder[] = [];
  for (const item of [...memorials, ...lunarAndNotes]) {
    if (!item?.id || seen.has(item.id)) continue;
    if (!Number.isFinite(item.daysAway) || item.daysAway < 0 || item.daysAway > maxDays) continue;
    seen.add(item.id);
    merged.push({ ...item, kind: inferReminderKind(item) });
  }
  merged.sort((a, b) => a.daysAway - b.daysAway || a.title.localeCompare(b.title, "vi"));
  return merged;
}

export interface UpcomingCulturalEvent {
  eventDetailId: string;
  title: string;
  daysAway: number;
  dateLabel: string;
  lunarLabel: string;
  region: string;
}

export function selectUpcomingCulturalEvents(
  remoteEvents: RemoteContentItem[],
  nowDate = new Date(),
  windowDays = 7,
): UpcomingCulturalEvent[] {
  if (!Array.isArray(remoteEvents) || remoteEvents.length === 0) return [];
  const base = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate(), 12);
  const found: UpcomingCulturalEvent[] = [];
  const seenIds = new Set<string>();

  for (let offset = 0; offset <= windowDays; offset += 1) {
    const date = new Date(base);
    date.setDate(base.getDate() + offset);
    const day = date.getDate();
    const month = date.getMonth() + 1;
    const year = date.getFullYear();
    const lunar = getReliableLunarDate(day, month, year);

    for (const item of remoteEvents) {
      if (!item?.id || item.verified !== true || seenIds.has(item.id)) continue;
      const eventDay = Number(item.day);
      const eventMonth = Number(item.month);
      if (!Number.isInteger(eventDay) || !Number.isInteger(eventMonth)) continue;
      const calendar = item.calendar === "SOLAR" ? "SOLAR" : "LUNAR";
      const matches =
        calendar === "SOLAR"
          ? day === eventDay && month === eventMonth
          : !lunar.isLeapMonth && lunar.lunarDay === eventDay && lunar.lunarMonth === eventMonth;
      if (!matches) continue;
      seenIds.add(item.id);
      found.push({
        eventDetailId: `api:${item.id}:${year}:${month}:${day}`,
        title: String(item.title || "Sự kiện văn hóa"),
        daysAway: offset,
        dateLabel: `${day}/${month}`,
        lunarLabel: `${lunar.lunarDay}/${lunar.lunarMonth} âm`,
        region: String(item.region || "Toàn quốc"),
      });
    }
  }

  found.sort((a, b) => a.daysAway - b.daysAway || a.title.localeCompare(b.title, "vi"));
  return found;
}

export interface LiveExploreCard {
  key: "culture" | "ritual" | "zen";
  eyebrow: string;
  title: string;
  description: string;
  image: string;
  imageSet?: string;
  buttonLabel: string;
  targetId?: string;
}

const DEFAULT_EXPLORE_CARDS: Record<"culture" | "ritual" | "zen", LiveExploreCard> = {
  culture: {
    key: "culture",
    eyebrow: "Văn hóa ba miền",
    title: "Đọc bài viết văn hóa",
    description: "Khám phá phong tục, tín ngưỡng và di sản ba miền Việt Nam được chọn lọc rõ nguồn.",
    image: "/images/temple_bac_bo.jpg",
    imageSet: "/images/temple_bac_bo-home-sm.webp 640w, /images/temple_bac_bo-home-lg.webp 1376w",
    buttonLabel: "Tìm bài viết",
  },
  ritual: {
    key: "ritual",
    eyebrow: "Thực hành nếp nhà",
    title: "Cẩm nang nghi lễ",
    description: "Xem các bước chuẩn bị và lưu ý thực hành nghi lễ chu đáo, linh hoạt theo từng gia đình.",
    image: "/images/ritual_ram.jpg",
    imageSet: "/images/ritual_ram-home-sm.webp 640w, /images/ritual_ram-home-lg.webp 1376w",
    buttonLabel: "Mở cẩm nang nghi lễ",
  },
  zen: {
    key: "zen",
    eyebrow: "Tĩnh tâm mỗi ngày",
    title: "Không gian thiền an trú",
    description: "Lắng đọng tâm tư, hít thở sâu theo nhịp chuông và tìm lại sự bình an nội tại.",
    image: "/images/zen_meditation.jpg",
    imageSet: "/images/zen_meditation-home-sm.webp 640w, /images/zen_meditation-home-lg.webp 1264w",
    buttonLabel: "Vào không gian thiền",
  },
};

export function buildLiveExploreCards(
  articles: RemoteContentItem[] = [],
  rituals: RemoteContentItem[] = [],
): LiveExploreCard[] {
  let cultureCard: LiveExploreCard = DEFAULT_EXPLORE_CARDS.culture;
  const approvedArticles = articles
    .filter((item) => item?.id && item.verified === true)
    .map(toCultureArticle);
  const pickedArticle = approvedArticles.find(canShowArticleImage) ?? approvedArticles[0];
  if (pickedArticle) {
    cultureCard = {
      key: "culture",
      eyebrow: pickedArticle.region || "Văn hóa Việt",
      title: pickedArticle.title,
      description: pickedArticle.excerpt || pickedArticle.subtitle || DEFAULT_EXPLORE_CARDS.culture.description,
      image: canShowArticleImage(pickedArticle) ? pickedArticle.image : DEFAULT_EXPLORE_CARDS.culture.image,
      imageSet: canShowArticleImage(pickedArticle) ? undefined : DEFAULT_EXPLORE_CARDS.culture.imageSet,
      buttonLabel: "Đọc bài viết",
      targetId: pickedArticle.id,
    };
  }

  let ritualCard: LiveExploreCard = DEFAULT_EXPLORE_CARDS.ritual;
  const approvedRituals = rituals
    .filter((item) => item?.id)
    .map(adaptRemoteRitual)
    .filter((ritual) => ritual.metadata?.editorialStatus === "published");
  const pickedRitual = approvedRituals.find((ritual) => ritual.imageApproved && ritual.image) ?? approvedRituals[0];
  if (pickedRitual) {
    ritualCard = {
      key: "ritual",
      eyebrow: pickedRitual.subBadgeOccasion || "Cẩm nang nghi lễ",
      title: pickedRitual.title,
      description: pickedRitual.desc || DEFAULT_EXPLORE_CARDS.ritual.description,
      image: pickedRitual.imageApproved && pickedRitual.image ? pickedRitual.image : DEFAULT_EXPLORE_CARDS.ritual.image,
      imageSet: pickedRitual.imageApproved && pickedRitual.image ? undefined : DEFAULT_EXPLORE_CARDS.ritual.imageSet,
      buttonLabel: "Xem hướng dẫn",
      targetId: pickedRitual.id,
    };
  }

  return [cultureCard, ritualCard, DEFAULT_EXPLORE_CARDS.zen];
}

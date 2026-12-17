const repository = require("../repositories/content.repository");
const ApiError = require("../utils/api-error");
const { pickVerifiedProverb, toProverbDto } = require("./proverb.service");
const { resolveReviewMetadata } = require("./content-review-metadata");
const { isCultureArticlePublished } = require("./culture-publication");
const { hasUsableChecklist } = require("./ritual-publication");
const { isRitualImagePubliclyApproved } = require("./ritual-publication");
const { editorialContentHash } = require("./editorial-content-hash");

const DAILY_PROVERB_EPOCH = Date.UTC(2026, 0, 1) / 86_400_000;

function vietnamDateKey(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Ho_Chi_Minh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const value = Object.fromEntries(
    parts.map((part) => [part.type, part.value]),
  );
  return `${value.year}-${value.month}-${value.day}`;
}

function dailyProverbIndex(dateKey, total) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const serialDay = Date.UTC(year, month - 1, day) / 86_400_000;
  return (((serialDay - DAILY_PROVERB_EPOCH) % total) + total) % total;
}

const REGION_LABELS = {
  NORTH: "Bắc Bộ",
  CENTRAL: "Trung Bộ",
  SOUTH: "Nam Bộ",
  NATIONWIDE: "Toàn quốc",
};
function articleDto(row) {
  return {
    id: row.slug,
    slug: row.slug,
    title: row.title,
    excerpt: row.excerpt,
    category: row.category,
    region: REGION_LABELS[row.region] || row.region,
    image: row.image_url,
    source: row.source,
    verified: row.verified,
    ...row.content,
  };
}
function ritualDto(row) {
  const imageApproved = row.approvedImage === true;
  const provenance = { ...(row.content_provenance || {}) };
  const imageFields = [
    "imageCaption",
    "imageCredit",
    "imageSource",
    "imageRightsBasis",
  ];
  if (!imageApproved) imageFields.forEach((field) => delete provenance[field]);
  const imageMetadata = imageApproved
    ? {
        approved: true,
        imageCaption: provenance.imageCaption,
        imageCredit: provenance.imageCredit,
        imageSource: provenance.imageSource,
        imageRightsBasis: provenance.imageRightsBasis,
      }
    : null;
  const imageUrl = imageApproved ? row.image_url : "";
  return {
    id: row.slug,
    slug: row.slug,
    title: row.title,
    desc: row.description,
    occasion: row.occasion,
    region: REGION_LABELS[row.region] || row.region,
    source: row.source,
    image: imageUrl,
    imageUrl,
    imageMetadata,
    verified: row.verified,
    contentProvenance: provenance,
    checklists: Array.isArray(row.checklists) ? row.checklists : [],
    preview: false,
    reviewMetadata: row.reviewMetadata,
    steps: row.ritual_steps.map((step) => ({
      stepNumber: String(step.step_number),
      title: step.title,
      desc: step.description,
    })),
    offerings: row.ritual_offerings.map((item) => ({
      id: item.offerings.id,
      name: item.offerings.name,
      desc: item.offerings.description || item.note || "",
      quantity: item.quantity,
      required: item.required,
    })),
    prayers: row.prayers.map((item) => ({
      title: item.title,
      content: item.content,
      source: item.source,
      verified: item.verified,
      preview: false,
      reviewMetadata: item.reviewMetadata,
      applicableTo: row.occasion,
    })),
  };
}
function calendarDto(row) {
  return {
    id: row.id,
    title: row.title,
    shortDesc: row.description || "",
    day: row.day,
    month: row.month,
    type: "festival",
    typeLabel: row.category || "Sự kiện văn hóa",
    region: REGION_LABELS[row.region] || row.region,
    source: row.source,
    verified: row.verified,
    calendar: row.calendar,
  };
}
async function listArticlesPage(query) {
  const pageSize = query.limit;
  const rawPageSize = 100;
  let scanOffset = query.offset || 0;
  const selected = [];

  while (selected.length < pageSize) {
    const rows = await repository.listArticles({
      ...query,
      limit: rawPageSize,
      offset: scanOffset,
    });
    if (!rows.length) break;
    for (let index = 0; index < rows.length; index += 1) {
      if (!isCultureArticlePublished(rows[index])) continue;
      selected.push(articleDto(rows[index]));
      if (selected.length === pageSize) {
        const nextOffset = scanOffset + index + 1;
        return {
          items: selected,
          nextOffset: nextOffset <= 5000 ? nextOffset : null,
        };
      }
    }
    if (rows.length < rawPageSize) break;
    scanOffset += rows.length;
  }

  return { items: selected, nextOffset: null };
}
async function listArticles(query) {
  return (await listArticlesPage(query)).items;
}
async function getArticle(slug) {
  const row = await repository.findArticle(slug);
  if (!row || !isCultureArticlePublished(row))
    throw new ApiError(404, "Culture article not found");
  return articleDto(row);
}
async function attachPrayerReviewMetadata(rows) {
  const records = Array.isArray(rows) ? rows : [rows];
  const ids = [
    ...new Set(
      records.flatMap((row) => row.prayers.map((prayer) => prayer.id)),
    ),
  ];
  if (!ids.length) return rows;
  const logs = await repository.findPrayerReviewLogs(ids);
  const logsByTarget = new Map();
  for (const log of logs) {
    if (!logsByTarget.has(log.target_id)) logsByTarget.set(log.target_id, []);
    logsByTarget.get(log.target_id).push(log);
  }
  for (const row of records) {
    row.prayers = row.prayers.filter((prayer) => {
      const review = resolveReviewMetadata(
        logsByTarget.get(prayer.id) || [],
        prayer.verified === true,
      );
      if (
        prayer.verified !== true ||
        prayer.editorial_status !== "PUBLISHED" ||
        !review ||
        !/^https:\/\//i.test(prayer.source || "")
      ) {
        prayer.reviewMetadata = null;
        return false;
      }
      prayer.reviewMetadata = review;
      return true;
    });
  }
  return rows;
}
async function attachRitualReviewMetadata(rows, optionsOnly = false) {
  const records = Array.isArray(rows) ? rows : [rows];
  const ids = records.map((row) => row.id);
  if (!ids.length) return rows;
  const logs = await repository.findRitualReviewLogs(ids, undefined, optionsOnly);
  const logsByTarget = new Map();
  for (const log of logs) {
    if (!logsByTarget.has(log.target_id)) logsByTarget.set(log.target_id, []);
    logsByTarget.get(log.target_id).push(log);
  }
  for (const row of records) {
    const logsForRecord = logsByTarget.get(row.id) || [];
    row.reviewMetadata = resolveReviewMetadata(
      logsForRecord,
      row.verified === true,
      { provenance: row.content_provenance },
    );
    const approvalLog = logsForRecord.find(
      (log) =>
        log.details?.after?.verified === true &&
        typeof log.details?.approvedContentHash === "string",
    );
    const recordForHash = { ...row };
    delete recordForHash.ritual_steps;
    delete recordForHash.ritual_offerings;
    delete recordForHash.prayers;
    delete recordForHash.reviewMetadata;
    delete recordForHash.approvedImage;
    row.approvedImage = isRitualImagePubliclyApproved(row, {
      reviewMetadata: row.reviewMetadata,
      approvedContentHash: approvalLog?.details?.approvedContentHash,
      currentContentHash: editorialContentHash(recordForHash),
    });
  }
  return rows;
}
async function collectPublishedRitualsPage(query, mapRitual, optionsOnly = false) {
  const pageSize = query.limit;
  const rawPageSize = 100;
  let scanOffset = query.offset || 0;
  const selected = [];

  while (selected.length < pageSize) {
    const rows = await repository.listRituals({
      ...query,
      limit: rawPageSize,
      offset: scanOffset,
    }, undefined, optionsOnly);
    if (!rows.length) break;
    if (optionsOnly) {
      await attachRitualReviewMetadata(rows, true);
    } else {
      await Promise.all([
        attachPrayerReviewMetadata(rows),
        attachRitualReviewMetadata(rows),
      ]);
    }
    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      if (
        row.editorial_status !== "PUBLISHED" ||
        !row.reviewMetadata ||
        !hasUsableChecklist(row.checklists)
      )
        continue;
      selected.push(mapRitual(row));
      if (selected.length === pageSize) {
        const nextOffset = scanOffset + index + 1;
        return {
          items: selected,
          nextOffset: nextOffset <= 5000 ? nextOffset : null,
        };
      }
    }
    if (rows.length < rawPageSize) break;
    scanOffset += rows.length;
  }

  return { items: selected, nextOffset: null };
}
// Public rituals retain the existing response format.
async function listRitualsPage(query) {
  return collectPublishedRitualsPage(query, ritualDto);
}

// Editorial choices use the database UUID for prayer linking.
async function listRitualOptionsPage(query) {
  return collectPublishedRitualsPage(query, (row) => ({
    id: row.id,
    title: row.title,
    region: row.region,
    category: row.category,
  }), true);
}
async function listRituals(query) {
  return (await listRitualsPage(query)).items;
}
async function getRitual(slug) {
  const row = await repository.findRitual(slug);
  if (!row) throw new ApiError(404, "Ritual not found");
  await Promise.all([
    attachPrayerReviewMetadata(row),
    attachRitualReviewMetadata(row),
  ]);
  if (
    row.editorial_status !== "PUBLISHED" ||
    !row.reviewMetadata ||
    !hasUsableChecklist(row.checklists)
  )
    throw new ApiError(404, "Ritual is not eligible for public delivery");
  return ritualDto(row);
}
async function listCalendarEvents(query) {
  return (await repository.listCalendarEvents(query)).map(calendarDto);
}
async function getCalendarEvent(id) {
  const row = await repository.findCalendarEvent(id);
  if (!row || !row.active) throw new ApiError(404, "Calendar event not found");
  return calendarDto(row);
}
async function getDailyProverb(date = vietnamDateKey()) {
  const total = await repository.countDailyProverbs();
  if (total < 365)
    throw new ApiError(503, "Daily proverb catalog is not ready");
  const sequence = dailyProverbIndex(date, total);
  const row = await repository.findDailyProverb(sequence);
  if (!row) throw new ApiError(503, "Daily proverb is unavailable");
  return {
    id: row.id,
    date,
    sequence: sequence + 1,
    cycleLength: total,
    content: row.content,
    meaning: row.meaning,
    category: row.category,
    source: {
      name: "VIVID – Vietnamese Idioms and Proverbs Benchmark",
      url: row.source,
      license: "MIT",
    },
    verified: row.verified,
  };
}

async function getReflectionProverb(context) {
  const categories =
    context === "KEO"
      ? ["Đức tính", "Bài học cuộc sống"]
      : ["Bài học cuộc sống", "Đức tính", "Tình cảm"];
  const proverb = await pickVerifiedProverb({ categories });
  if (!proverb) throw new ApiError(503, "Reflection proverb is unavailable");
  return toProverbDto(proverb);
}

module.exports = {
  listArticles,
  listArticlesPage,
  getArticle,
  listRituals,
  listRitualsPage,
  listRitualOptionsPage,
  getRitual,
  listCalendarEvents,
  getCalendarEvent,
  getDailyProverb,
  getReflectionProverb,
  dailyProverbIndex,
  vietnamDateKey,
};

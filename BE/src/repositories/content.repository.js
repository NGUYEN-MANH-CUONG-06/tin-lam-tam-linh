const prisma = require("../config/prisma");
const { DAILY_PROVERB_SOURCE } = require("../constants/content");

function listArticles({ region, category, limit, offset = 0 }, client = prisma) { return client.culture_articles.findMany({ where: { active: true, verified: true, editorial_status: "PUBLISHED", members_only: false, ...(region ? { region } : {}), ...(category ? { category } : {}) }, orderBy: [{ created_at: "asc" }, { id: "asc" }], skip: offset, take: limit }); }
function findArticle(slug, client = prisma) { return client.culture_articles.findFirst({ where: { slug, active: true, verified: true, editorial_status: "PUBLISHED", members_only: false } }); }
function listRituals(
  { region, category: occasion, limit, offset = 0 },
  client = prisma,
  optionsOnly = false,
) {
  return client.rituals.findMany({
    where: {
      active: true,
      verified: true,
      editorial_status: "PUBLISHED",
      ...(region ? { region } : {}),
      ...(occasion ? { occasion } : {}),
    },
    orderBy: [{ created_at: "asc" }, { id: "asc" }],
    skip: offset,
    take: limit,
    include: optionsOnly ? undefined : {
      ritual_steps: { orderBy: { step_number: "asc" } },
      ritual_offerings: { include: { offerings: true } },
      prayers: {
        where: {
          active: true,
          verified: true,
          editorial_status: "PUBLISHED",
        },
      },
    },
  });
}
function findRitual(slug, client = prisma) { return client.rituals.findFirst({ where: { slug, active: true, verified: true, editorial_status: "PUBLISHED" }, include: { ritual_steps: { orderBy: { step_number: "asc" } }, ritual_offerings: { include: { offerings: true } }, prayers: { where: { active: true, verified: true, editorial_status: "PUBLISHED" } } } }); }
function findPrayerReviewLogs(ids, client = prisma) {
  return client.admin_audit_logs.findMany({ where: { target_type: "prayers", target_id: { in: ids }, action: "CONTENT_REVIEW_UPDATED" }, orderBy: { created_at: "desc" }, select: { target_id: true, details: true, created_at: true, users: { select: { full_name: true } } } });
}
async function optionReviewLogs(ids, client) {
  if (!ids.length) return [];
  const { Prisma } = require("@prisma/client");
  const targets = Prisma.join(ids.map(id => Prisma.sql`${id}::uuid`));
  // Preserve older visibility events for resolveReviewMetadata.
  const rows = await client.$queryRaw`
    SELECT l.target_id, l.details, l.created_at, u.full_name
    FROM admin_audit_logs AS l
    LEFT JOIN users AS u ON u.id = l.actor_id
    WHERE l.target_type = 'rituals'
      AND l.action = 'CONTENT_REVIEW_UPDATED'
      AND l.target_id IN (${targets})
    ORDER BY l.created_at DESC
  `;
  return rows.map(({ full_name, ...log }) => ({
    ...log, users: { full_name },
  }));
}

function findRitualReviewLogs(ids, client = prisma, optionsOnly = false) {
  if (optionsOnly) return optionReviewLogs(ids, client);
  return client.admin_audit_logs.findMany({ where: { target_type: "rituals", target_id: { in: ids }, action: "CONTENT_REVIEW_UPDATED" }, orderBy: { created_at: "desc" }, select: { target_id: true, details: true, created_at: true, users: { select: { full_name: true } } } });
}
function listCalendarEvents({ month, category, limit, offset = 0 }, client = prisma) { return client.calendar_events.findMany({ where: { active: true, verified: true, editorial_status: "PUBLISHED", ...(month ? { month } : {}), ...(category ? { category } : {}) }, orderBy: [{ month: "asc" }, { day: "asc" }, { title: "asc" }], skip: offset, take: limit }); }
function findCalendarEvent(id, client = prisma) { return client.calendar_events.findFirst({ where: { id, active: true, verified: true, editorial_status: "PUBLISHED" } }); }
const dailyProverbWhere = { active: true, verified: true, source: DAILY_PROVERB_SOURCE };
function countDailyProverbs(client = prisma) { return client.proverbs.count({ where: dailyProverbWhere }); }
function findDailyProverb(index, client = prisma) { return client.proverbs.findFirst({ where: dailyProverbWhere, orderBy: { content: "asc" }, skip: index }); }

module.exports = { listArticles, findArticle, listRituals, findRitual, findPrayerReviewLogs, findRitualReviewLogs, listCalendarEvents, findCalendarEvent, countDailyProverbs, findDailyProverb };

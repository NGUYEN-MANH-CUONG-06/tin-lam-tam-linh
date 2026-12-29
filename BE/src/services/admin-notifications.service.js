const { randomUUID } = require("node:crypto");
const prisma = require("../config/prisma");
const ApiError = require("../utils/api-error");

const PAGE_SIZE = 20;
const BATCH_SIZE = 500;

async function listBroadcasts({ page = 1 } = {}, db = prisma) {
  const where = { action: "SYSTEM_NOTIFICATION_SENT" };
  const [items, total] = await Promise.all([
    db.admin_audit_logs.findMany({
      where,
      orderBy: [{ created_at: "desc" }, { id: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        target_id: true,
        details: true,
        created_at: true,
        users: {
          select: { full_name: true, email: true },
        },
      },
    }),
    db.admin_audit_logs.count({ where }),
  ]);

  return {
    items,
    total,
    page,
    pageSize: PAGE_SIZE,
  };
}

async function broadcastNotification(
  { audience, targetEmail, title, message, actorId },
  db = prisma,
  now = new Date(),
) {
  let recipientIds = [];
  let normalizedEmail = null;

  if (audience === "TARGET_EMAIL") {
    normalizedEmail = (targetEmail || "").trim().toLowerCase();
    const user = await db.users.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (!user) {
      throw new ApiError(404, "Không tìm thấy người dùng với email này.");
    }
    recipientIds = [user.id];
  } else if (audience === "ACTIVE_MEMBERS") {
    const subs = await db.subscriptions.findMany({
      where: {
        status: "ACTIVE",
        expires_at: { gt: now },
        users: { status: "ACTIVE" },
      },
      distinct: ["user_id"],
      select: { user_id: true },
    });
    recipientIds = subs.map((row) => row.user_id);
  } else if (audience === "ALL_ACTIVE") {
    const users = await db.users.findMany({
      where: { status: "ACTIVE" },
      select: { id: true },
    });
    recipientIds = users.map((row) => row.id);
  } else {
    throw new ApiError(422, "Nhóm người nhận không hợp lệ.");
  }

  const uniqueRecipients = Array.from(new Set(recipientIds));
  if (!uniqueRecipients.length) {
    throw new ApiError(422, "Không có người nhận hợp lệ cho nhóm đối tượng đã chọn.");
  }

  const campaignId = randomUUID();
  const campaignPrefix = campaignId.slice(0, 12);

  for (let i = 0; i < uniqueRecipients.length; i += BATCH_SIZE) {
    const chunk = uniqueRecipients.slice(i, i + BATCH_SIZE);
    await db.notifications.createMany({
      data: chunk.map((userId) => ({
        user_id: userId,
        type: "SYSTEM",
        title,
        message,
        dedupe_key: `sys:${campaignPrefix}:${userId}`,
        data: {
          campaignId,
          audience,
          source: "admin_broadcast",
        },
      })),
      skipDuplicates: true,
    });
  }

  await db.admin_audit_logs.create({
    data: {
      actor_id: actorId,
      action: "SYSTEM_NOTIFICATION_SENT",
      target_type: "notifications",
      target_id: campaignId,
      details: {
        campaignId,
        audience,
        targetEmail: normalizedEmail,
        recipientCount: uniqueRecipients.length,
        title,
        message,
      },
    },
  });

  return {
    campaignId,
    audience,
    recipientCount: uniqueRecipients.length,
    title,
    createdAt: now,
  };
}

module.exports = { listBroadcasts, broadcastNotification };

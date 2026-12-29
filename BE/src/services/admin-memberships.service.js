const prisma = require("../config/prisma");
const ApiError = require("../utils/api-error");

const PAGE_SIZE = 20;
const DAY_MS = 24 * 60 * 60 * 1000;

const PLAN_CATALOG = Object.freeze({
  TAM_AN_MONTHLY: Object.freeze({
    code: "TAM_AN_MONTHLY",
    name: "Tâm An tháng",
    priceMonthly: 49000,
    priceYearly: 0,
  }),
  TAM_AN_YEARLY: Object.freeze({
    code: "TAM_AN_YEARLY",
    name: "Tâm An năm",
    priceMonthly: 0,
    priceYearly: 499000,
  }),
});

const PLAN_CODES = Object.keys(PLAN_CATALOG);

async function listMemberships(
  { page = 1, q = "", status = "ALL" } = {},
  db = prisma,
  now = new Date(),
) {
  const sevenDaysAhead = new Date(now.getTime() + 7 * DAY_MS);

  const where = {
    ...(status === "ALL" ? {} : { status }),
    ...(q
      ? {
          users: {
            OR: [
              { email: { contains: q, mode: "insensitive" } },
              { full_name: { contains: q, mode: "insensitive" } },
            ],
          },
        }
      : {}),
  };

  const [
    rows,
    total,
    activeCount,
    activeMonthlyCount,
    activeYearlyCount,
    expiringWithin7DaysCount,
    expiredCount,
    cancelledCount,
  ] = await Promise.all([
    db.subscriptions.findMany({
      where,
      orderBy: [{ updated_at: "desc" }, { id: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        user_id: true,
        status: true,
        started_at: true,
        expires_at: true,
        cancelled_at: true,
        provider: true,
        provider_subscription_id: true,
        created_at: true,
        updated_at: true,
        users: {
          select: { id: true, full_name: true, email: true, status: true },
        },
        membership_plans: {
          select: { id: true, code: true, name: true },
        },
      },
    }),
    db.subscriptions.count({ where }),
    db.subscriptions.count({
      where: { status: "ACTIVE", expires_at: { gt: now } },
    }),
    db.subscriptions.count({
      where: {
        status: "ACTIVE",
        expires_at: { gt: now },
        membership_plans: { code: "TAM_AN_MONTHLY" },
      },
    }),
    db.subscriptions.count({
      where: {
        status: "ACTIVE",
        expires_at: { gt: now },
        membership_plans: { code: "TAM_AN_YEARLY" },
      },
    }),
    db.subscriptions.count({
      where: {
        status: "ACTIVE",
        expires_at: { gt: now, lte: sevenDaysAhead },
      },
    }),
    db.subscriptions.count({
      where: {
        OR: [
          { status: "EXPIRED" },
          { status: "ACTIVE", expires_at: { lte: now } },
        ],
      },
    }),
    db.subscriptions.count({
      where: { status: "CANCELLED" },
    }),
  ]);

  return {
    items: rows.map((row) => ({
      ...row,
      isCurrentlyActive:
        row.status === "ACTIVE" &&
        Boolean(row.expires_at && new Date(row.expires_at) > now),
    })),
    total,
    page,
    pageSize: PAGE_SIZE,
    stats: {
      activeCount,
      activeMonthlyCount,
      activeYearlyCount,
      expiringWithin7DaysCount,
      expiredCount,
      cancelledCount,
    },
  };
}

async function grantMembership(
  { email, planCode, days, note, actorId },
  db = prisma,
  now = new Date(),
) {
  const planSpec = PLAN_CATALOG[planCode];
  if (!planSpec) {
    throw new ApiError(422, "Gói hội viên không hợp lệ.");
  }

  const normalizedEmail = email.trim().toLowerCase();

  return db.$transaction(async (tx) => {
    const user = await tx.users.findUnique({
      where: { email: normalizedEmail },
      select: { id: true, full_name: true, email: true, status: true },
    });

    if (!user) {
      throw new ApiError(404, "Không tìm thấy người dùng với email này.");
    }

    if (user.status !== "ACTIVE") {
      throw new ApiError(422, "Chỉ có thể cấp hội viên cho tài khoản đang hoạt động.");
    }

    await tx.$queryRaw`
      SELECT id FROM users
      WHERE id = ${user.id}::uuid
      FOR UPDATE
    `;

    const plan = await tx.membership_plans.upsert({
      where: { code: planSpec.code },
      update: {},
      create: {
        code: planSpec.code,
        name: planSpec.name,
        price_monthly: planSpec.priceMonthly,
        price_yearly: planSpec.priceYearly,
        features: ["Chiêm nghiệm AI theo năm"],
      },
    });

    const existing = await tx.subscriptions.findFirst({
      where: {
        user_id: user.id,
        status: "ACTIVE",
        membership_plans: {
          code: { in: PLAN_CODES },
        },
      },
      orderBy: { expires_at: "desc" },
    });

    const baseTime =
      existing?.expires_at && new Date(existing.expires_at) > now
        ? new Date(existing.expires_at)
        : now;
    const newExpiresAt = new Date(baseTime.getTime() + days * DAY_MS);
    const providerRef = `ADMIN:${actorId.slice(0, 8)}:${now.getTime()}`;

    const subscriptionData = {
      plan_id: plan.id,
      status: "ACTIVE",
      expires_at: newExpiresAt,
      cancelled_at: null,
      provider: "ADMIN_MANUAL",
      provider_subscription_id: providerRef,
      updated_at: now,
    };

    const subscription = existing
      ? await tx.subscriptions.update({
          where: { id: existing.id },
          data: subscriptionData,
        })
      : await tx.subscriptions.create({
          data: {
            ...subscriptionData,
            user_id: user.id,
            started_at: now,
          },
        });

    await tx.admin_audit_logs.create({
      data: {
        actor_id: actorId,
        action: "ADMIN_MEMBERSHIP_GRANTED",
        target_type: "subscriptions",
        target_id: subscription.id,
        details: {
          userId: user.id,
          email: user.email,
          planCode: planSpec.code,
          days,
          previousExpiresAt: existing?.expires_at ?? null,
          newExpiresAt,
          note,
        },
      },
    });

    await tx.notifications.create({
      data: {
        user_id: user.id,
        type: "MEMBERSHIP",
        title: "Cập nhật gói Hội viên Tâm An",
        message: `Tài khoản của bạn vừa được cộng ${days} ngày gói ${planSpec.name}. Thời hạn hiệu lực mới đến ${newExpiresAt.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}.`,
        dedupe_key: `adm-mem:${subscription.id.slice(0, 12)}:${now.getTime()}`,
        data: {
          subscriptionId: subscription.id,
          planCode: planSpec.code,
          days,
          source: "admin_manual",
        },
      },
    });

    return {
      subscription,
      user: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
      },
      planCode: planSpec.code,
      days,
    };
  });
}

async function cancelMembership(
  { id, note, actorId },
  db = prisma,
  now = new Date(),
) {
  return db.$transaction(async (tx) => {
    const sub = await tx.subscriptions.findUnique({
      where: { id },
      select: {
        id: true,
        user_id: true,
        status: true,
        expires_at: true,
        users: {
          select: { id: true, email: true },
        },
      },
    });

    if (!sub) {
      throw new ApiError(404, "Không tìm thấy gói hội viên.");
    }

    if (sub.status !== "ACTIVE") {
      throw new ApiError(409, "Gói hội viên này không còn ở trạng thái hoạt động.");
    }

    await tx.$queryRaw`
      SELECT id FROM users
      WHERE id = ${sub.user_id}::uuid
      FOR UPDATE
    `;

    const lockedSub = await tx.subscriptions.findUnique({
      where: { id },
      select: {
        id: true,
        user_id: true,
        status: true,
        expires_at: true,
        users: {
          select: { id: true, email: true },
        },
      },
    });

    if (!lockedSub) {
      throw new ApiError(404, "Không tìm thấy gói hội viên.");
    }

    if (lockedSub.status !== "ACTIVE") {
      throw new ApiError(409, "Gói hội viên này không còn ở trạng thái hoạt động.");
    }

    if (typeof tx.subscriptions.updateMany === "function") {
      const changed = await tx.subscriptions.updateMany({
        where: { id: lockedSub.id, status: "ACTIVE" },
        data: {
          status: "CANCELLED",
          cancelled_at: now,
          updated_at: now,
        },
      });
      if (!changed.count) {
        throw new ApiError(409, "Gói hội viên này không còn ở trạng thái hoạt động.");
      }
    } else {
      await tx.subscriptions.update({
        where: { id: lockedSub.id },
        data: {
          status: "CANCELLED",
          cancelled_at: now,
          updated_at: now,
        },
      });
    }

    await tx.admin_audit_logs.create({
      data: {
        actor_id: actorId,
        action: "ADMIN_MEMBERSHIP_CANCELLED",
        target_type: "subscriptions",
        target_id: lockedSub.id,
        details: {
          userId: lockedSub.user_id,
          email: lockedSub.users?.email ?? null,
          previousExpiresAt: lockedSub.expires_at,
          note,
        },
      },
    });

    return {
      id: lockedSub.id,
      status: "CANCELLED",
      cancelled_at: now,
    };
  });
}

module.exports = {
  listMemberships,
  grantMembership,
  cancelMembership,
  PLAN_CATALOG,
};

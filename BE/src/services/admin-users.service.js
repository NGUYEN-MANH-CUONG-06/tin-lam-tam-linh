const prisma = require("../config/prisma");
const ApiError = require("../utils/api-error");
const { ROLE } = require("../constants/role.constant");

const PAGE_SIZE = 20;

async function listUsers(
  { page = 1, q = "", role = "ALL", status = "ALL" } = {},
  db = prisma,
  now = new Date(),
) {
  const where = {
    ...(role === "ALL" ? {} : { role }),
    ...(status === "ALL" ? {} : { status }),
    ...(q
      ? {
          OR: [
            { email: { contains: q, mode: "insensitive" } },
            { full_name: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [items, total, statusGroups] = await Promise.all([
    db.users.findMany({
      where,
      orderBy: [{ created_at: "desc" }, { id: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        full_name: true,
        email: true,
        role: true,
        status: true,
        email_verified_at: true,
        last_login_at: true,
        created_at: true,
        subscriptions: {
          where: {
            status: "ACTIVE",
            expires_at: { gt: now },
          },
          orderBy: { expires_at: "desc" },
          take: 1,
          select: {
            id: true,
            expires_at: true,
            membership_plans: {
              select: { code: true, name: true },
            },
          },
        },
        _count: {
          select: {
            payment_orders: true,
            digital_orders: true,
            mood_checkins: true,
          },
        },
      },
    }),
    db.users.count({ where }),
    db.users.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
  ]);

  const summary = {
    total: 0,
    active: 0,
    pendingVerification: 0,
    inactive: 0,
    banned: 0,
  };

  for (const row of statusGroups) {
    const count = Number(row._count?._all || 0);
    summary.total += count;
    if (row.status === "ACTIVE") summary.active = count;
    else if (row.status === "PENDING_EMAIL_VERIFICATION") summary.pendingVerification = count;
    else if (row.status === "INACTIVE") summary.inactive = count;
    else if (row.status === "BANNED") summary.banned = count;
  }

  return {
    items: items.map((user) => ({
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      role: user.role,
      status: user.status,
      email_verified_at: user.email_verified_at,
      last_login_at: user.last_login_at,
      created_at: user.created_at,
      activeSubscription: user.subscriptions?.[0]
        ? {
            id: user.subscriptions[0].id,
            expires_at: user.subscriptions[0].expires_at,
            planCode: user.subscriptions[0].membership_plans?.code ?? null,
            planName: user.subscriptions[0].membership_plans?.name ?? null,
          }
        : null,
      counts: {
        membershipOrders: user._count?.payment_orders ?? 0,
        digitalOrders: user._count?.digital_orders ?? 0,
        moodCheckins: user._count?.mood_checkins ?? 0,
      },
    })),
    total,
    page,
    pageSize: PAGE_SIZE,
    summary,
  };
}

async function updateUserStatus(
  { id, status, reason, actorId },
  db = prisma,
  now = new Date(),
) {
  if (id === actorId) {
    throw new ApiError(422, "Không thể tự thay đổi trạng thái tài khoản của chính bạn.");
  }

  return db.$transaction(async (tx) => {
    if (typeof tx.$queryRaw === "function") {
      await tx.$queryRaw`
        SELECT id FROM users
        WHERE id = ${id}::uuid
        FOR UPDATE
      `;
    }

    const target = await tx.users.findUnique({
      where: { id },
      select: {
        id: true,
        full_name: true,
        email: true,
        role: true,
        status: true,
      },
    });

    if (!target) {
      throw new ApiError(404, "Không tìm thấy người dùng.");
    }

    if (target.role === ROLE.ADMIN) {
      throw new ApiError(422, "Không thể thay đổi trạng thái tài khoản Quản trị viên tại đây.");
    }

    if (target.status === "PENDING_EMAIL_VERIFICATION" && status === "ACTIVE") {
      throw new ApiError(422, "Tài khoản chưa xác thực email không thể kích hoạt thủ công.");
    }

    if (target.status === status) {
      return target;
    }

    const updated = await tx.users.update({
      where: { id },
      data: {
        status,
        updated_at: now,
      },
      select: {
        id: true,
        full_name: true,
        email: true,
        role: true,
        status: true,
      },
    });

    if (status !== "ACTIVE") {
      await tx.refresh_tokens.updateMany({
        where: {
          user_id: id,
          revoked_at: null,
        },
        data: {
          revoked_at: now,
        },
      });
    }

    await tx.admin_audit_logs.create({
      data: {
        actor_id: actorId,
        action: "USER_STATUS_CHANGED",
        target_type: "users",
        target_id: id,
        details: {
          email: target.email,
          before: { status: target.status },
          after: { status },
          reason,
        },
      },
    });

    return updated;
  });
}

module.exports = { listUsers, updateUserStatus };

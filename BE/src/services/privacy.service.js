const prisma = require("../config/prisma");
const ApiError = require("../utils/api-error");
const { comparePassword } = require("../utils/password");

const PERSONAL_CONTENT_MODELS = [
  "incense_sessions",
  "reminders",
  "notifications",
  "favorites",
  "wishes",
  "mood_checkins",
  "xin_xam_draws",
  "xin_keo_sessions",
  "calendar_notes",
  "memorials",
  "horoscope_readings",
  "astrology_profiles",
  "physiognomy_analyses",
  "user_divinations",
  "virtual_sanctuaries",
  "file_assets",
  "analytics_events",
  "ai_generation_logs",
  "password_reset_tokens",
];

const EXTRA_ACCOUNT_MODELS = [
  "refresh_tokens",
  "email_verification_tokens",
  "push_subscriptions",
  "reading_usage",
  "user_topics",
  "user_settings",
  "digital_inventory",
  "digital_item_uses",
  "partnership_requests",
];

async function clearPersonalContent(userId) {
  await prisma.$transaction(async (tx) => {
    // Delete dependent incense records before memorials. Keep account and payment receipts.
    for (const model of PERSONAL_CONTENT_MODELS) {
      await tx[model].deleteMany({ where: { user_id: userId } });
    }
    await tx.family_trees.deleteMany({ where: { owner_user_id: userId } });
  });
}

async function deleteAccount(
  { userId, confirmEmail, password },
  db = prisma,
  verifyPasswordFn = comparePassword,
) {
  const user = await db.users.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      role: true,
      status: true,
      password_hash: true,
    },
  });

  if (!user) {
    throw new ApiError(404, "Không tìm thấy tài khoản.");
  }

  if (user.role !== "USER") {
    throw new ApiError(
      422,
      "Tài khoản quản trị hoặc biên tập viên không thể tự xóa trực tiếp. Hãy thu hồi quyền trong Cổng quản trị trước.",
    );
  }

  if (
    typeof confirmEmail !== "string" ||
    confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()
  ) {
    throw new ApiError(422, "Email xác nhận không khớp với tài khoản hiện tại.");
  }

  if (typeof password === "string" && password.length > 0) {
    const valid = await verifyPasswordFn(password, user.password_hash);
    if (!valid) {
      throw new ApiError(400, "Mật khẩu xác nhận không đúng.");
    }
  }

  await db.$transaction(async (tx) => {
    if (typeof tx.$queryRaw === "function") {
      const [locked] = await tx.$queryRaw`
        SELECT id, role, email
        FROM users
        WHERE id = ${userId}::uuid
        FOR UPDATE
      `;
      if (!locked) {
        throw new ApiError(404, "Không tìm thấy tài khoản.");
      }
      if (locked.role !== "USER") {
        throw new ApiError(
          422,
          "Tài khoản quản trị hoặc biên tập viên không thể tự xóa trực tiếp. Hãy thu hồi quyền trong Cổng quản trị trước.",
        );
      }
    }

    const auditCount = await tx.admin_audit_logs.count({
      where: { actor_id: userId },
    });
    if (auditCount > 0) {
      throw new ApiError(
        409,
        "Tài khoản có nhật ký kiểm toán quản trị nên không thể xóa trực tiếp.",
      );
    }

    if (tx.membership_interests?.deleteMany) {
      await tx.membership_interests.deleteMany({
        where: {
          email: { equals: user.email, mode: "insensitive" },
        },
      });
    }

    for (const model of [...PERSONAL_CONTENT_MODELS, ...EXTRA_ACCOUNT_MODELS]) {
      await tx[model].deleteMany({ where: { user_id: userId } });
    }
    await tx.family_trees.deleteMany({ where: { owner_user_id: userId } });
    await tx.users.delete({ where: { id: userId } });
  });

  return { deleted: true, email: user.email };
}

module.exports = { clearPersonalContent, deleteAccount };

const prisma = require("../config/prisma");
const ApiError = require("../utils/api-error");

const ORDER_ID_PATTERN = /^(?:[a-f0-9]{32}|DI[a-f0-9]{30})$/i;

/**
 * Safely closes a user's own PENDING checkout window by marking it EXPIRED.
 * Uses the same user-row FOR UPDATE lock as sepay-ipn.service.js so a late
 * or concurrent payment confirmation can never be overwritten.
 */
async function cancelPendingOrder(userId, orderId, db = prisma, now = new Date()) {
  if (typeof orderId !== "string" || !ORDER_ID_PATTERN.test(orderId)) {
    throw new ApiError(404, "Không tìm thấy đơn.");
  }

  const model = orderId.startsWith("DI") ? "digital_orders" : "payment_orders";

  return db.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM users
      WHERE id = ${userId}::uuid
      FOR UPDATE
    `;

    const order = await tx[model].findFirst({
      where: {
        id: orderId,
        user_id: userId,
      },
      select: {
        id: true,
        status: true,
        expires_at: true,
      },
    });

    if (!order) {
      throw new ApiError(404, "Không tìm thấy đơn.");
    }

    if (order.status === "PAID") {
      return {
        id: order.id,
        status: "PAID",
        alreadyPaid: true,
      };
    }

    if (order.status !== "PENDING") {
      return {
        id: order.id,
        status: order.status,
        unchanged: true,
      };
    }

    const nextExpiresAt = order.expires_at > now ? now : order.expires_at;

    const changed = await tx[model].updateMany({
      where: {
        id: order.id,
        user_id: userId,
        status: "PENDING",
      },
      data: {
        status: "EXPIRED",
        expires_at: nextExpiresAt,
      },
    });

    if (!changed.count) {
      const latest = await tx[model].findFirst({
        where: { id: order.id, user_id: userId },
        select: { id: true, status: true },
      });
      return {
        id: order.id,
        status: latest?.status ?? order.status,
        alreadyPaid: latest?.status === "PAID",
        unchanged: latest?.status !== "PAID",
      };
    }

    return {
      id: order.id,
      status: "EXPIRED",
      closed: true,
    };
  });
}

module.exports = { cancelPendingOrder };

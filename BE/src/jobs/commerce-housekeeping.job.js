const prisma = require("../config/prisma");

/**
 * Expire stale PENDING orders and lapsed ACTIVE subscriptions.
 * Late confirmed payments for EXPIRED orders remain eligible for
 * settlement through sepay-ipn.service.js and sepay-reconcile.service.js.
 */
async function run(db = prisma, now = new Date()) {
  const [expiredPayments, expiredDigitals, expiredSubs] = await Promise.all([
    db.payment_orders.updateMany({
      where: {
        status: "PENDING",
        expires_at: { lte: now },
      },
      data: { status: "EXPIRED" },
    }),
    db.digital_orders.updateMany({
      where: {
        status: "PENDING",
        expires_at: { lte: now },
      },
      data: { status: "EXPIRED" },
    }),
    db.subscriptions.updateMany({
      where: {
        status: "ACTIVE",
        expires_at: { lte: now },
      },
      data: {
        status: "EXPIRED",
        updated_at: now,
      },
    }),
  ]);

  return {
    expiredPaymentOrders: expiredPayments.count,
    expiredDigitalOrders: expiredDigitals.count,
    expiredSubscriptions: expiredSubs.count,
  };
}

function start(db = prisma, logger, intervalMs = 5 * 60 * 1000) {
  let pending;
  let closed = false;

  function tick() {
    if (pending || closed) return;
    pending = run(db, new Date())
      .then((result) => {
        const total =
          result.expiredPaymentOrders +
          result.expiredDigitalOrders +
          result.expiredSubscriptions;
        if (total > 0 && logger?.info) {
          logger.info("Commerce housekeeping updated expired records", result);
        }
      })
      .catch((error) => {
        logger?.warn?.("Commerce housekeeping run interrupted", {
          message: error?.message,
        });
      })
      .finally(() => {
        pending = undefined;
      });
  }

  const timer = setInterval(tick, intervalMs);
  timer.unref();
  tick();

  return async () => {
    closed = true;
    clearInterval(timer);
    await pending;
  };
}

module.exports = { run, start };

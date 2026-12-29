const env = require("../config/env");
const prisma = require("../config/prisma");
const { DIGITAL_ITEMS } = require("../constants/digital-items");

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function toVnDateKey(value) {
  const shifted = new Date(new Date(value).getTime() + VN_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function normalizeEnvBucket(paymentEnvironment) {
  if (paymentEnvironment === "production") return "production";
  if (paymentEnvironment === "sandbox") return "sandbox";
  return "legacy";
}

function buildDailySeries(days, now, membershipPaid, digitalPaid) {
  const todayKey = toVnDateKey(now);
  const [y, m, d] = todayKey.split("-").map(Number);
  const todayVnMidnightUtc = Date.UTC(y, m - 1, d) - VN_OFFSET_MS;

  const map = new Map();
  for (let i = days - 1; i >= 0; i -= 1) {
    const key = toVnDateKey(new Date(todayVnMidnightUtc - i * DAY_MS + VN_OFFSET_MS));
    map.set(key, {
      date: key,
      membershipVnd: 0,
      digitalVnd: 0,
      totalVnd: 0,
      orders: 0,
    });
  }

  for (const row of membershipPaid) {
    if (!row.paid_at) continue;
    const key = toVnDateKey(row.paid_at);
    const bucket = map.get(key);
    if (!bucket) continue;
    bucket.membershipVnd += Number(row.amount || 0);
    bucket.totalVnd += Number(row.amount || 0);
    bucket.orders += 1;
  }

  for (const row of digitalPaid) {
    if (!row.paid_at) continue;
    const key = toVnDateKey(row.paid_at);
    const bucket = map.get(key);
    if (!bucket) continue;
    bucket.digitalVnd += Number(row.amount || 0);
    bucket.totalVnd += Number(row.amount || 0);
    bucket.orders += 1;
  }

  return Array.from(map.values());
}

async function getRevenueSummary(
  { environment = "production", days = 30 } = {},
  db = prisma,
  runtimeEnv = env,
  now = new Date(),
) {
  const envFilter = environment === "ALL" ? {} : { payment_environment: environment };
  const todayKey = toVnDateKey(now);
  const [y, m, d] = todayKey.split("-").map(Number);
  const since = new Date(Date.UTC(y, m - 1, d) - VN_OFFSET_MS - (days - 1) * DAY_MS);

  const [
    membershipGroups,
    digitalGroups,
    digitalByItem,
    membershipPaid,
    digitalPaid,
    openAlertsCount,
    openDigitalReviewsCount,
    activeSubscriptionsCount,
  ] = await Promise.all([
    db.payment_orders.groupBy({
      by: ["status", "payment_environment"],
      _count: { _all: true },
      _sum: { amount: true },
    }),
    db.digital_orders.groupBy({
      by: ["status", "payment_environment"],
      _count: { _all: true },
      _sum: { amount: true },
    }),
    db.digital_orders.groupBy({
      by: ["item_code"],
      where: { status: "PAID", ...envFilter },
      _count: { _all: true },
      _sum: { amount: true, quantity: true },
    }),
    db.payment_orders.findMany({
      where: { status: "PAID", paid_at: { gte: since }, ...envFilter },
      select: { amount: true, paid_at: true },
    }),
    db.digital_orders.findMany({
      where: { status: "PAID", paid_at: { gte: since }, ...envFilter },
      select: { amount: true, paid_at: true },
    }),
    db.payment_alerts.count({ where: { status: "OPEN" } }),
    db.digital_orders.count({ where: { payment_review_status: "OPEN" } }),
    db.subscriptions.count({ where: { status: "ACTIVE", expires_at: { gt: now } } }),
  ]);

  const byEnvironment = {
    production: { paidRevenueVnd: 0, paidOrders: 0 },
    sandbox: { paidRevenueVnd: 0, paidOrders: 0 },
    legacy: { paidRevenueVnd: 0, paidOrders: 0 },
  };

  let membershipRevenueVnd = 0;
  let digitalRevenueVnd = 0;
  let paidOrderCount = 0;
  let pendingOrderCount = 0;
  let expiredOrderCount = 0;
  let failedOrCancelledCount = 0;

  const accumulate = (rows, category) => {
    for (const row of rows) {
      const count = Number(row._count?._all || 0);
      const amount = Number(row._sum?.amount || 0);
      const envBucket = normalizeEnvBucket(row.payment_environment);

      if (row.status === "PAID") {
        byEnvironment[envBucket].paidRevenueVnd += amount;
        byEnvironment[envBucket].paidOrders += count;
      }

      if (environment !== "ALL" && row.payment_environment !== environment) {
        continue;
      }

      if (row.status === "PAID") {
        paidOrderCount += count;
        if (category === "membership") membershipRevenueVnd += amount;
        else digitalRevenueVnd += amount;
      } else if (row.status === "PENDING") {
        pendingOrderCount += count;
      } else if (row.status === "EXPIRED") {
        expiredOrderCount += count;
      } else if (["FAILED", "CANCELLED", "ABANDONED"].includes(row.status)) {
        failedOrCancelledCount += count;
      }
    }
  };

  accumulate(membershipGroups, "membership");
  accumulate(digitalGroups, "digital");

  const itemSalesMap = new Map();
  for (const row of digitalByItem) {
    itemSalesMap.set(row.item_code, {
      paidOrders: Number(row._count?._all || 0),
      unitsSold: Number(row._sum?.quantity || 0),
      revenueVnd: Number(row._sum?.amount || 0),
    });
  }

  const digitalCatalog = Object.values(DIGITAL_ITEMS).map((item) => {
    const sales = itemSalesMap.get(item.code) || {
      paidOrders: 0,
      unitsSold: 0,
      revenueVnd: 0,
    };
    return {
      code: item.code,
      name: item.name,
      kind: item.kind,
      price: item.price,
      saleEnabled: item.saleEnabled,
      paidOrders: sales.paidOrders,
      unitsSold: sales.unitsSold,
      revenueVnd: sales.revenueVnd,
    };
  });

  return {
    environment,
    days,
    byEnvironment,
    totals: {
      paidRevenueVnd: membershipRevenueVnd + digitalRevenueVnd,
      membershipRevenueVnd,
      digitalRevenueVnd,
      paidOrderCount,
      pendingOrderCount,
      expiredOrderCount,
      failedOrCancelledCount,
      openAlertsCount,
      openDigitalReviewsCount,
      activeSubscriptionsCount,
    },
    digitalCatalog,
    dailySeries: buildDailySeries(days, now, membershipPaid, digitalPaid),
    config: {
      currentSePayEnv: runtimeEnv.SEPAY_ENV,
      membershipSalesEnabled: Boolean(runtimeEnv.MEMBERSHIP_SALES_ENABLED),
      digitalSalesEnabled: Boolean(runtimeEnv.DIGITAL_SALES_ENABLED),
    },
  };
}

module.exports = { getRevenueSummary, toVnDateKey };

const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";
process.env.DATABASE_URL ||= "postgresql://test:test@127.0.0.1:5432/test";
process.env.JWT_ACCESS_SECRET ||= "unit-test-only-access-secret-32chars";

const { run: runCommerceHousekeeping } = require("../src/jobs/commerce-housekeeping.job");
const { cancelPendingOrder } = require("../src/services/payment-order-cancel.service");
const { getRevenueSummary } = require("../src/services/admin-revenue.service");
const { updateUserStatus } = require("../src/services/admin-users.service");
const {
  grantMembership,
  cancelMembership,
} = require("../src/services/admin-memberships.service");
const { broadcastNotification } = require("../src/services/admin-notifications.service");

const USER_ID = "00000000-0000-4000-8000-000000000001";
const ACTOR_ID = "00000000-0000-4000-8000-000000000099";
const ORDER_ID = "a".repeat(32);
const DIGITAL_ORDER_ID = "DI" + "b".repeat(30);
const SUB_ID = "11111111-1111-4111-8111-111111111111";
const NOW = new Date("2026-12-28T12:00:00Z");

test("commerce housekeeping expires overdue PENDING orders and ACTIVE subscriptions", async () => {
  const calls = [];
  const db = {
    payment_orders: {
      async updateMany(args) {
        calls.push(["payment_orders", args]);
        return { count: 2 };
      },
    },
    digital_orders: {
      async updateMany(args) {
        calls.push(["digital_orders", args]);
        return { count: 3 };
      },
    },
    subscriptions: {
      async updateMany(args) {
        calls.push(["subscriptions", args]);
        return { count: 4 };
      },
    },
  };

  const result = await runCommerceHousekeeping(db, NOW);
  assert.deepEqual(result, {
    expiredPaymentOrders: 2,
    expiredDigitalOrders: 3,
    expiredSubscriptions: 4,
  });
  assert.equal(calls[0][1].data.status, "EXPIRED");
  assert.deepEqual(calls[0][1].where, { status: "PENDING", expires_at: { lte: NOW } });
  assert.equal(calls[1][1].data.status, "EXPIRED");
  assert.deepEqual(calls[2][1].where, { status: "ACTIVE", expires_at: { lte: NOW } });
  assert.equal(calls[2][1].data.status, "EXPIRED");
});

test("cancelPendingOrder marks PENDING order EXPIRED, protects PAID, and rejects invalid/foreign IDs", async () => {
  const state = {
    order: {
      id: ORDER_ID,
      user_id: USER_ID,
      status: "PENDING",
      expires_at: new Date(NOW.getTime() + 60_000),
    },
  };

  const tx = {
    $queryRaw: async () => [{ id: USER_ID }],
    payment_orders: {
      findFirst: async ({ where }) =>
        where.id === state.order.id && where.user_id === state.order.user_id
          ? { ...state.order }
          : null,
      updateMany: async ({ where, data }) => {
        if (where.id !== state.order.id || where.status !== state.order.status) {
          return { count: 0 };
        }
        Object.assign(state.order, data);
        return { count: 1 };
      },
    },
    digital_orders: {
      findFirst: async () => null,
    },
  };
  const db = { $transaction: async (fn) => fn(tx) };

  await assert.rejects(
    cancelPendingOrder(USER_ID, "bad-id", db, NOW, { assertEnv: async () => {}, sepayEnv: "sandbox" }),
    (err) => err.statusCode === 404,
  );
  await assert.rejects(
    cancelPendingOrder(USER_ID, DIGITAL_ORDER_ID, db, NOW, { assertEnv: async () => {}, sepayEnv: "sandbox" }),
    (err) => err.statusCode === 404,
  );

  const closed = await cancelPendingOrder(
    USER_ID,
    ORDER_ID,
    db,
    NOW,
    { assertEnv: async () => {}, sepayEnv: "sandbox" },
  );
  assert.equal(closed.status, "EXPIRED");
  assert.equal(closed.closed, true);
  assert.equal(state.order.status, "EXPIRED");
  assert.equal(state.order.expires_at.getTime(), NOW.getTime());

  state.order.status = "PAID";
  const protectedPaid = await cancelPendingOrder(
    USER_ID,
    ORDER_ID,
    db,
    NOW,
    { assertEnv: async () => {}, sepayEnv: "sandbox" },
  );
  assert.equal(protectedPaid.status, "PAID");
  assert.equal(protectedPaid.alreadyPaid, true);
  assert.equal(state.order.status, "PAID");
});

test("getRevenueSummary separates production vs sandbox revenue and builds catalog + dailySeries", async () => {
  const db = {
    payment_orders: {
      groupBy: async () => [
        { status: "PAID", payment_environment: "production", _count: { _all: 2 }, _sum: { amount: 98000 } },
        { status: "PAID", payment_environment: "sandbox", _count: { _all: 5 }, _sum: { amount: 245000 } },
        { status: "PENDING", payment_environment: "production", _count: { _all: 1 }, _sum: { amount: 49000 } },
      ],
      findMany: async () => [
        { amount: 49000, paid_at: new Date("2026-12-28T03:00:00Z") },
        { amount: 49000, paid_at: new Date("2026-12-27T03:00:00Z") },
      ],
    },
    digital_orders: {
      groupBy: async (args) => {
        if (args.by[0] === "item_code") {
          return [{ item_code: "ROYAL_LANTERN", _count: { _all: 3 }, _sum: { amount: 27000, quantity: 3 } }];
        }
        return [
          { status: "PAID", payment_environment: "production", _count: { _all: 3 }, _sum: { amount: 27000 } },
          { status: "EXPIRED", payment_environment: "production", _count: { _all: 2 }, _sum: { amount: 18000 } },
        ];
      },
      findMany: async () => [{ amount: 27000, paid_at: new Date("2026-12-28T05:00:00Z") }],
      count: async () => 1,
    },
    payment_alerts: { count: async () => 2 },
    subscriptions: { count: async () => 7 },
  };

  const summary = await getRevenueSummary(
    { environment: "production", days: 7 },
    db,
    { SEPAY_ENV: "sandbox", MEMBERSHIP_SALES_ENABLED: true, DIGITAL_SALES_ENABLED: false },
    NOW,
  );

  assert.equal(summary.totals.paidRevenueVnd, 125000);
  assert.equal(summary.totals.membershipRevenueVnd, 98000);
  assert.equal(summary.totals.digitalRevenueVnd, 27000);
  assert.equal(summary.totals.pendingOrderCount, 1);
  assert.equal(summary.totals.expiredOrderCount, 2);
  assert.equal(summary.totals.openAlertsCount, 2);
  assert.equal(summary.totals.openDigitalReviewsCount, 1);
  assert.equal(summary.totals.activeSubscriptionsCount, 7);
  assert.equal(summary.byEnvironment.production.paidRevenueVnd, 125000);
  assert.equal(summary.byEnvironment.sandbox.paidRevenueVnd, 245000);
  assert.equal(summary.dailySeries.length, 7);
  assert.equal(summary.dailySeries[6].totalVnd, 76000);
  assert.equal(summary.dailySeries[6].orders, 2);
  const lantern = summary.digitalCatalog.find((x) => x.code === "ROYAL_LANTERN");
  assert.equal(lantern.unitsSold, 3);
  assert.equal(lantern.revenueVnd, 27000);
  assert.equal(summary.config.membershipSalesEnabled, true);
  assert.equal(summary.config.digitalSalesEnabled, false);
});

test("updateUserStatus blocks self and admin targets, revokes tokens on ban, and writes audit log", async () => {
  await assert.rejects(
    updateUserStatus({ id: ACTOR_ID, status: "BANNED", reason: "Testing self ban", actorId: ACTOR_ID }, {}, NOW),
    (err) => err.statusCode === 422,
  );

  let revokedTokens = 0;
  const audits = [];
  const users = new Map([
    [ACTOR_ID, { id: ACTOR_ID, full_name: "Admin", email: "a@x.vn", role: "ADMIN", status: "ACTIVE" }],
    ["00000000-0000-4000-8000-000000000002", { id: "00000000-0000-4000-8000-000000000002", full_name: "Other Admin", email: "a2@x.vn", role: "ADMIN", status: "ACTIVE" }],
    [USER_ID, { id: USER_ID, full_name: "Member", email: "u@x.vn", role: "USER", status: "ACTIVE" }],
  ]);

  const tx = {
    users: {
      findUnique: async ({ where }) => users.get(where.id) || null,
      update: async ({ where, data }) => {
        const next = { ...users.get(where.id), ...data };
        users.set(where.id, next);
        return next;
      },
    },
    refresh_tokens: {
      updateMany: async () => {
        revokedTokens += 1;
        return { count: 3 };
      },
    },
    admin_audit_logs: {
      create: async ({ data }) => {
        audits.push(data);
        return data;
      },
    },
  };
  const db = { $transaction: async (fn) => fn(tx) };

  await assert.rejects(
    updateUserStatus(
      { id: "00000000-0000-4000-8000-000000000002", status: "BANNED", reason: "Not allowed", actorId: ACTOR_ID },
      db,
      NOW,
    ),
    (err) => err.statusCode === 422,
  );

  const updated = await updateUserStatus(
    { id: USER_ID, status: "BANNED", reason: "Violation of community policy", actorId: ACTOR_ID },
    db,
    NOW,
  );
  assert.equal(updated.status, "BANNED");
  assert.equal(revokedTokens, 1);
  assert.equal(audits.length, 1);
  assert.equal(audits[0].action, "USER_STATUS_CHANGED");
  assert.equal(audits[0].details.after.status, "BANNED");
});

test("grantMembership extends active sub or creates new sub, and cancelMembership audits cancellation", async () => {
  const audits = [];
  const notifications = [];
  const existingExpiry = new Date("2027-01-10T12:00:00Z");
  let sub = {
    id: SUB_ID,
    user_id: USER_ID,
    plan_id: "plan-monthly",
    status: "ACTIVE",
    expires_at: existingExpiry,
  };

  const tx = {
    $queryRaw: async () => [{ id: USER_ID }],
    users: {
      findUnique: async ({ where }) =>
        where.email === "u@x.vn"
          ? { id: USER_ID, full_name: "Member", email: "u@x.vn", status: "ACTIVE" }
          : null,
    },
    membership_plans: {
      upsert: async ({ where }) => ({ id: `plan-${where.code}`, code: where.code }),
    },
    subscriptions: {
      findFirst: async () => (sub ? { ...sub } : null),
      findUnique: async ({ where }) =>
        sub && where.id === sub.id ? { ...sub, users: { id: USER_ID, email: "u@x.vn" } } : null,
      update: async ({ data }) => {
        sub = { ...sub, ...data };
        return sub;
      },
      create: async ({ data }) => {
        sub = { id: SUB_ID, ...data };
        return sub;
      },
    },
    admin_audit_logs: {
      create: async ({ data }) => {
        audits.push(data);
        return data;
      },
    },
    notifications: {
      create: async ({ data }) => {
        notifications.push(data);
        return data;
      },
    },
  };
  const db = { $transaction: async (fn) => fn(tx) };

  const extended = await grantMembership(
    { email: "U@x.vn", planCode: "TAM_AN_YEARLY", days: 10, note: "Ho tro doi soat thu cong", actorId: ACTOR_ID },
    db,
    NOW,
  );
  assert.equal(extended.subscription.expires_at.toISOString(), "2027-01-20T12:00:00.000Z");
  assert.equal(extended.subscription.provider, "ADMIN_MANUAL");
  assert.equal(notifications.length, 1);
  assert.equal(audits[0].action, "ADMIN_MEMBERSHIP_GRANTED");

  sub = null;
  const created = await grantMembership(
    { email: "u@x.vn", planCode: "TAM_AN_MONTHLY", days: 30, note: "Cap moi cho tai khoan ho tro", actorId: ACTOR_ID },
    db,
    NOW,
  );
  assert.equal(created.subscription.expires_at.toISOString(), "2027-01-27T12:00:00.000Z");

  const cancelled = await cancelMembership(
    { id: SUB_ID, note: "Hoan tien theo yeu cau khach", actorId: ACTOR_ID },
    db,
    NOW,
  );
  assert.equal(cancelled.status, "CANCELLED");
  assert.equal(audits[2].action, "ADMIN_MEMBERSHIP_CANCELLED");

  await assert.rejects(
    cancelMembership({ id: SUB_ID, note: "Huy lai goi da huy", actorId: ACTOR_ID }, db, NOW),
    (err) => err.statusCode === 409,
  );
});

test("broadcastNotification creates deduped SYSTEM notifications and audits campaign", async () => {
  const inserted = [];
  const audits = [];
  const db = {
    users: {
      findUnique: async ({ where }) => (where.email === "one@x.vn" ? { id: USER_ID } : null),
      findMany: async () => [{ id: USER_ID }, { id: "00000000-0000-4000-8000-000000000002" }],
    },
    subscriptions: {
      findMany: async () => [{ user_id: USER_ID }],
    },
    notifications: {
      createMany: async ({ data, skipDuplicates }) => {
        assert.equal(skipDuplicates, true);
        inserted.push(...data);
        return { count: data.length };
      },
    },
    admin_audit_logs: {
      create: async ({ data }) => {
        audits.push(data);
        return data;
      },
    },
  };

  await assert.rejects(
    broadcastNotification(
      { audience: "TARGET_EMAIL", targetEmail: "missing@x.vn", title: "Xin chao", message: "Thong bao thu nghiem he thong", actorId: ACTOR_ID },
      db,
      NOW,
    ),
    (err) => err.statusCode === 404,
  );

  const resAll = await broadcastNotification(
    { audience: "ALL_ACTIVE", title: "Bao tri", message: "He thong bao tri trong 15 phut toi.", actorId: ACTOR_ID },
    db,
    NOW,
  );
  assert.equal(resAll.recipientCount, 2);
  assert.equal(inserted.length, 2);
  assert.notEqual(inserted[0].dedupe_key, inserted[1].dedupe_key);
  assert.match(inserted[0].dedupe_key, /^sys:/);
  assert.equal(audits[0].action, "SYSTEM_NOTIFICATION_SENT");
  assert.equal(audits[0].target_id, resAll.campaignId);

  const resMembers = await broadcastNotification(
    { audience: "ACTIVE_MEMBERS", title: "Uu dai hoi vien", message: "Cap nhat thu vien hoi vien thang nay.", actorId: ACTOR_ID },
    db,
    NOW,
  );
  assert.equal(resMembers.recipientCount, 1);
});

const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";
process.env.DATABASE_URL ||= "postgresql://test:test@127.0.0.1:5432/test";
process.env.JWT_ACCESS_SECRET ||= "unit-test-only-access-secret-32chars";

const { cancelPendingOrder } = require("../src/services/payment-order-cancel.service");
const { updateUserStatus } = require("../src/services/admin-users.service");
const { cancelMembership } = require("../src/services/admin-memberships.service");
const { createEmailVerificationService } = require("../src/services/email-verification.service");
const { ACCOUNT_STATUS } = require("../src/constants/role.constant");
const { callYearlyAiProvider } = require("../src/services/horoscope.service");
const logger = require("../src/utils/logger");

const USER_ID = "00000000-0000-4000-8000-000000000001";
const ACTOR_ID = "00000000-0000-4000-8000-000000000099";
const ORDER_ID = "a".repeat(32);
const DIGITAL_ORDER_ID = "DI" + "b".repeat(30);
const SUB_ID = "11111111-1111-4111-8111-111111111111";
const NOW = new Date("2026-12-28T12:00:00Z");

test("cancelPendingOrder blocks VNPay, cross-environment, and unexpired PERMANENT digital orders", async () => {
  const makeDb = (order, isDigital = false) => {
    const table = isDigital ? "digital_orders" : "payment_orders";
    const tx = {
      $queryRaw: async () => [{ id: USER_ID }],
      [table]: {
        findFirst: async () => ({ ...order }),
        updateMany: async () => ({ count: 1 }),
      },
    };
    return { $transaction: async (fn) => fn(tx) };
  };

  // Lowercase di prefix rejected by case-sensitive pattern
  await assert.rejects(
    cancelPendingOrder(USER_ID, "di" + "b".repeat(30), makeDb({}, true), NOW, {
      assertEnv: async () => {},
      sepayEnv: "sandbox",
    }),
    (err) => err.statusCode === 404,
  );

  // VNPay order blocked
  await assert.rejects(
    cancelPendingOrder(
      USER_ID,
      ORDER_ID,
      makeDb({
        id: ORDER_ID,
        status: "PENDING",
        expires_at: new Date(NOW.getTime() - 1000),
        payment_provider: "VNPAY",
        payment_environment: "sandbox",
      }),
      NOW,
      { assertEnv: async () => {}, sepayEnv: "sandbox" },
    ),
    (err) => err.statusCode === 409,
  );

  // Cross-environment order blocked
  await assert.rejects(
    cancelPendingOrder(
      USER_ID,
      ORDER_ID,
      makeDb({
        id: ORDER_ID,
        status: "PENDING",
        expires_at: new Date(NOW.getTime() - 1000),
        payment_provider: "SEPAY",
        payment_environment: "production",
      }),
      NOW,
      { assertEnv: async () => {}, sepayEnv: "sandbox" },
    ),
    (err) => err.statusCode === 409,
  );

  // Unexpired PERMANENT digital item blocked
  await assert.rejects(
    cancelPendingOrder(
      USER_ID,
      DIGITAL_ORDER_ID,
      makeDb(
        {
          id: DIGITAL_ORDER_ID,
          status: "PENDING",
          expires_at: new Date(NOW.getTime() + 60_000),
          payment_provider: "SEPAY",
          payment_environment: "sandbox",
          item_code: "GOLDEN_LOTUS",
        },
        true,
      ),
      NOW,
      { assertEnv: async () => {}, sepayEnv: "sandbox" },
    ),
    (err) => err.statusCode === 409,
  );

  // Expired PERMANENT digital item allowed
  const closed = await cancelPendingOrder(
    USER_ID,
    DIGITAL_ORDER_ID,
    makeDb(
      {
        id: DIGITAL_ORDER_ID,
        status: "PENDING",
        expires_at: new Date(NOW.getTime() - 1000),
        payment_provider: "SEPAY",
        payment_environment: "sandbox",
        item_code: "GOLDEN_LOTUS",
      },
      true,
    ),
    NOW,
    { assertEnv: async () => {}, sepayEnv: "sandbox" },
  );
  assert.equal(closed.status, "EXPIRED");
  assert.equal(closed.closed, true);
});

test("email verification commits wrong attempts and blocks INACTIVE / concurrent BAN", async () => {
  const user = {
    id: USER_ID,
    email: "otp@example.com",
    status: ACCOUNT_STATUS.PENDING_EMAIL_VERIFICATION,
    email_verified_at: null,
  };
  const records = [];
  const prisma = {
    email_verification_tokens: {
      async create({ data }) {
        const rec = { ...data, id: `tok-${records.length + 1}`, created_at: new Date(NOW), used_at: null };
        records.push(rec);
        return rec;
      },
      async findFirst({ where }) {
        return records.find((r) => !where.used_at && r.used_at === null && r.attempt_count < 5) || null;
      },
      async updateMany({ where, data }) {
        let count = 0;
        for (const r of records) {
          if (where.id && r.id !== where.id) continue;
          if (where.used_at === null && r.used_at !== null) continue;
          if (typeof where.attempt_count === "number" && r.attempt_count !== where.attempt_count) continue;
          Object.assign(r, data);
          count += 1;
        }
        return { count };
      },
    },
    users: {
      async findUnique() {
        return { status: user.status };
      },
      async update({ data }) {
        Object.assign(user, data);
        return user;
      },
    },
    $transaction: async (fn) => fn(prisma),
  };

  const service = createEmailVerificationService({
    prisma,
    userRepository: {
      findByEmail: async () => ({ ...user, status: ACCOUNT_STATUS.PENDING_EMAIL_VERIFICATION }),
    },
    secret: "otp-secret",
    now: () => new Date(NOW),
    generateCode: () => "123456",
    emailService: {
      isConfigured: () => true,
      sendEmailVerificationCodeEmail: async () => {},
    },
  });

  await service.request(user.email);

  // Wrong code commits attempt_count = 1 even though verify() throws 400
  await assert.rejects(service.verify(user.email, "000000"), (err) => err.statusCode === 400);
  assert.equal(records[0].attempt_count, 1);

  // Concurrent ban before transaction lock blocks activation even with valid OTP
  user.status = ACCOUNT_STATUS.BANNED;
  await assert.rejects(service.verify(user.email, "123456"), (err) => err.statusCode === 400);
  assert.equal(user.status, ACCOUNT_STATUS.BANNED);

  // INACTIVE status also rejected
  user.status = ACCOUNT_STATUS.INACTIVE;
  await assert.rejects(service.verify(user.email, "123456"), (err) => err.statusCode === 400);
});

test("updateUserStatus refuses manual PENDING_EMAIL_VERIFICATION -> ACTIVE activation", async () => {
  const tx = {
    $queryRaw: async () => [{ id: USER_ID }],
    users: {
      findUnique: async () => ({
        id: USER_ID,
        full_name: "Pending",
        email: "p@x.vn",
        role: "USER",
        status: "PENDING_EMAIL_VERIFICATION",
      }),
    },
  };
  await assert.rejects(
    updateUserStatus(
      { id: USER_ID, status: "ACTIVE", reason: "Trying manual activation", actorId: ACTOR_ID },
      { $transaction: async (fn) => fn(tx) },
      NOW,
    ),
    (err) => err.statusCode === 422,
  );
});

test("cancelMembership re-reads status after acquiring user row lock", async () => {
  let reads = 0;
  const tx = {
    $queryRaw: async () => [{ id: USER_ID }],
    subscriptions: {
      findUnique: async () => {
        reads += 1;
        return {
          id: SUB_ID,
          user_id: USER_ID,
          status: reads === 1 ? "ACTIVE" : "CANCELLED",
          expires_at: NOW,
          users: { id: USER_ID, email: "u@x.vn" },
        };
      },
      updateMany: async () => {
        throw new Error("Should not update after locked re-read shows CANCELLED");
      },
    },
    admin_audit_logs: {
      create: async () => {
        throw new Error("Should not audit cancelled subscription");
      },
    },
  };
  await assert.rejects(
    cancelMembership(
      { id: SUB_ID, note: "Cancel race test", actorId: ACTOR_ID },
      { $transaction: async (fn) => fn(tx) },
      NOW,
    ),
    (err) => err.statusCode === 409,
  );
  assert.equal(reads, 2);
});

test("callYearlyAiProvider falls back to Groq when Gemini returns invalid JSON", async () => {
  const validGroqReading = {
    sections: [
      {
        title: "Nhịp điệu chung",
        body: "Một năm nên giữ nhịp sinh hoạt điều độ, sắp xếp công việc rõ ràng và quan tâm đến sức bền tinh thần.",
      },
      {
        title: "Điểm nên quan sát",
        body: "Dành thời gian nhìn lại các ưu tiên quan trọng trước khi nhận thêm trách nhiệm mới trong từng giai đoạn.",
      },
      {
        title: "Gợi ý hành động",
        body: "Lập kế hoạch theo từng tháng ngắn hạn và duy trì thói quen nghỉ ngơi đều đặn để giữ sự tỉnh táo.",
      },
    ],
  };

  let calls = 0;
  const result = await callYearlyAiProvider({
    prompt: "test prompt",
    apiKey: "gem-key",
    model: "gemini-3.8-flash",
    groqKey: "groq-key",
    groqModel: "openai/gpt-oss-20b",
    fetchImpl: async (url) => {
      calls += 1;
      if (String(url).includes("generativelanguage")) {
        return {
          ok: true,
          json: async () => ({
            candidates: [{ content: { parts: [{ text: "{bad json" }] } }],
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          choices: [{ message: { content: JSON.stringify(validGroqReading) } }],
        }),
      };
    },
  });

  assert.equal(calls, 2);
  assert.equal(result.provider, "groq");
  assert.equal(result.reading.sections.length, 3);
});

test("logger preserves primary message when context contains message and handles BigInt", () => {
  const original = console.error;
  const captured = [];
  console.error = (line) => captured.push(line);
  try {
    logger.error("Server failed to start", { message: "boom", count: 42n });
  } finally {
    console.error = original;
  }
  assert.equal(captured.length, 1);
  const parsed = JSON.parse(captured[0]);
  assert.equal(parsed.message, "Server failed to start");
  assert.equal(parsed.errorMessage, "boom");
  assert.equal(parsed.count, "42");
});

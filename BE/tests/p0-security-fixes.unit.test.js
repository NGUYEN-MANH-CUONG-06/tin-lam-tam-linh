const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

process.env.NODE_ENV = "test";
process.env.DATABASE_URL ||= "postgresql://test:test@127.0.0.1:5432/test";

const { createEmailVerificationService } = require("../src/services/email-verification.service");
const { ACCOUNT_STATUS } = require("../src/constants/role.constant");
const createPrismaClient = require("../src/config/create-prisma-client");
const signalAdminRepository = require("../src/repositories/signal-admin.repository");

function verificationFixture(initialStatus = ACCOUNT_STATUS.PENDING_EMAIL_VERIFICATION) {
  let clock = new Date("2026-12-28T07:00:00.000Z");
  const user = { id: "user-1", email: "user@example.com", status: initialStatus, email_verified_at: null };
  const records = [];
  const sent = [];
  let failDelivery = false;
  const prisma = {
    email_verification_tokens: {
      async create({ data }) {
        const record = { ...data, id: `tok-${records.length + 1}`, created_at: new Date(clock), used_at: null };
        records.push(record);
        return record;
      },
      async findFirst({ where }) {
        return records.find((r) => {
          if (where.user_id && r.user_id !== where.user_id) return false;
          if (where.used_at === null && r.used_at !== null) return false;
          if (where.expires_at?.gt && !(r.expires_at > where.expires_at.gt)) return false;
          if (where.created_at?.gt && !(r.created_at > where.created_at.gt)) return false;
          if (where.attempt_count?.lt !== undefined && !(r.attempt_count < where.attempt_count.lt)) return false;
          return true;
        }) ?? null;
      },
      async updateMany({ where, data }) {
        let count = 0;
        for (const r of records) {
          if (where.id && r.id !== where.id) continue;
          if (where.user_id && r.user_id !== where.user_id) continue;
          if (where.token_hash && r.token_hash !== where.token_hash) continue;
          if (where.used_at === null && r.used_at !== null) continue;
          if (where.expires_at?.gt && !(r.expires_at > where.expires_at.gt)) continue;
          if (where.attempt_count !== undefined && typeof where.attempt_count === "number" && r.attempt_count !== where.attempt_count) continue;
          if (where.attempt_count?.lt !== undefined && !(r.attempt_count < where.attempt_count.lt)) continue;
          Object.assign(r, data);
          count += 1;
        }
        return { count };
      },
    },
    users: {
      async update({ data }) {
        Object.assign(user, data);
        return user;
      },
    },
    $transaction: (fn) => fn(prisma),
  };
  const service = createEmailVerificationService({
    prisma,
    userRepository: { findByEmail: async () => user },
    secret: "test-secret",
    now: () => new Date(clock),
    generateCode: () => "654321",
    emailService: {
      isConfigured: () => true,
      sendEmailVerificationCodeEmail: async (_email, code) => {
        if (failDelivery) throw new Error("smtp down");
        sent.push(code);
      },
    },
  });
  return {
    service,
    records,
    sent,
    user,
    setFailDelivery: (value) => { failDelivery = value; },
    advanceSeconds: (seconds) => { clock = new Date(clock.getTime() + seconds * 1000); },
  };
}

test("email verification enforces 60s resend cooldown and allows resend after SMTP failure", async () => {
  const fx = verificationFixture();
  await fx.service.request(fx.user.email);
  assert.equal(fx.sent.length, 1);

  // Immediate repeat inside 60s window is silently suppressed
  await fx.service.request(fx.user.email);
  assert.equal(fx.sent.length, 1);

  // After 61s a new code can be issued
  fx.advanceSeconds(61);
  fx.setFailDelivery(true);
  await assert.rejects(fx.service.request(fx.user.email), (e) => e.statusCode === 503);

  // Because failed delivery marked token used_at, immediate retry succeeds
  fx.setFailDelivery(false);
  await fx.service.request(fx.user.email);
  assert.equal(fx.sent.length, 2);
});

test("email verification rejects BANNED users and locks code after 5 wrong attempts", async () => {
  const banned = verificationFixture(ACCOUNT_STATUS.BANNED);
  await assert.rejects(banned.service.verify(banned.user.email, "654321"), (e) => e.statusCode === 400);

  const fx = verificationFixture();
  await fx.service.request(fx.user.email);
  for (let i = 0; i < 5; i += 1) {
    await assert.rejects(fx.service.verify(fx.user.email, "000000"), (e) => e.statusCode === 400);
  }
  assert.equal(fx.records[0].attempt_count, 5);
  assert.ok(fx.records[0].used_at instanceof Date);
  await assert.rejects(fx.service.verify(fx.user.email, "654321"), (e) => e.statusCode === 400);
});

test("buildPgOptions strips URL ssl parameters when CA certificate is provided", () => {
  const certPath = path.resolve(__dirname, "../certs/prod-ca-2021.crt");
  const options = createPrismaClient.buildPgOptions(
    "postgresql://user:pass@db.example.com:5432/app?sslmode=disable&sslrootcert=bad&sslcert=c&sslkey=k&schema=public",
    certPath,
  );
  const parsed = new URL(options.connectionString);
  assert.equal(parsed.searchParams.has("sslmode"), false);
  assert.equal(parsed.searchParams.has("sslrootcert"), false);
  assert.equal(parsed.searchParams.has("sslcert"), false);
  assert.equal(parsed.searchParams.has("sslkey"), false);
  assert.equal(parsed.searchParams.get("schema"), "public");
  assert.equal(options.ssl.rejectUnauthorized, true);
  assert.ok(Buffer.isBuffer(options.ssl.ca));
});

test("signal-admin repository list passes status-free countWhere to groupBy while preserving scope", async () => {
  let capturedGroupWhere = null;
  let capturedFindWhere = null;
  const mockClient = {
    admin_audit_logs: {
      findMany: async () => [{ target_id: "sig-1" }],
    },
    signals: {
      findMany: async ({ where }) => {
        if (capturedFindWhere === null) capturedFindWhere = where;
        return [];
      },
      count: async () => 0,
      groupBy: async ({ where }) => {
        capturedGroupWhere = where;
        return [{ editorial_status: "APPROVED", _count: { _all: 2 } }];
      },
    },
  };

  const result = await signalAdminRepository.list(
    { q: "an yên", page: 1, status: "PUBLISHED", mood: "PEACEFUL", contextKey: "general" },
    mockClient,
    "editor-1",
  );

  assert.equal(result.stats.statuses.APPROVED, 2);
  const groupStr = JSON.stringify(capturedGroupWhere);
  assert.equal(groupStr.includes("editorial_status"), false);
  assert.equal(groupStr.includes("sig-1"), true);
  assert.equal(groupStr.includes("an yên"), true);
  assert.equal(groupStr.includes("PEACEFUL"), true);
  assert.equal(JSON.stringify(capturedFindWhere).includes("PUBLISHED"), true);
});

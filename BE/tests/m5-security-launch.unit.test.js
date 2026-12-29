const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";
process.env.DATABASE_URL ||= "postgresql://test:test@127.0.0.1:5432/test";
process.env.JWT_ACCESS_SECRET ||= "unit-test-only-access-secret-32chars";

const { redactSensitive } = require("../src/utils/logger");
const securityHeaders = require("../src/middleware/securityHeaders.middleware");
const { deleteAccount } = require("../src/services/privacy.service");
const { evaluateProductionReadiness } = require("../scripts/production-preflight");

test("logger.redactSensitive masks secret keys, query params, and circular objects safely", () => {
  const input = {
    method: "POST",
    path: "/api/v1/auth/reset?token=abc123&code=654321&ok=1",
    password: "secret-password",
    authorization: "Bearer eyJhbGciOi",
    nested: {
      refreshToken: "raw-refresh-token",
      SEPAY_SECRET_KEY: "sepay-secret",
      GEMINI_API_KEY: "gem-key",
      otp: "123456",
      safeField: "visible",
    },
  };
  input.self = input;

  const redacted = redactSensitive(input);
  assert.equal(redacted.password, "[REDACTED]");
  assert.equal(redacted.authorization, "[REDACTED]");
  assert.equal(redacted.nested.refreshToken, "[REDACTED]");
  assert.equal(redacted.nested.SEPAY_SECRET_KEY, "[REDACTED]");
  assert.equal(redacted.nested.GEMINI_API_KEY, "[REDACTED]");
  assert.equal(redacted.nested.otp, "[REDACTED]");
  assert.equal(redacted.nested.safeField, "visible");
  assert.equal(redacted.path, "/api/v1/auth/reset?token=[REDACTED]&code=[REDACTED]&ok=1");
  assert.equal(redacted.self, "[CIRCULAR]");
});

test("securityHeaders sets hardened HTTP response headers", () => {
  let captured = null;
  let calledNext = false;
  securityHeaders(
    {},
    {
      set(headers) {
        captured = headers;
      },
    },
    () => {
      calledNext = true;
    },
  );
  assert.equal(calledNext, true);
  assert.equal(captured["X-Content-Type-Options"], "nosniff");
  assert.equal(captured["X-Frame-Options"], "DENY");
  assert.equal(captured["Referrer-Policy"], "strict-origin-when-cross-origin");
  assert.equal(captured["X-DNS-Prefetch-Control"], "off");
  assert.equal(captured["Cross-Origin-Resource-Policy"], "same-site");
  assert.ok(captured["Permissions-Policy"].includes("camera=()"));
});

test("deleteAccount enforces role, email, password, and audit-log guards before deleting USER data", async () => {
  const deletedTables = [];
  const makeDb = (user, auditCount = 0) => ({
    users: {
      findUnique: async () => user,
    },
    $transaction: async (fn) => {
      const tx = new Proxy(
        {
          admin_audit_logs: {
            count: async () => auditCount,
          },
          users: {
            delete: async ({ where }) => {
              deletedTables.push(["users", where.id]);
              return { id: where.id };
            },
          },
        },
        {
          get(target, prop) {
            if (prop in target) return target[prop];
            return {
              deleteMany: async ({ where }) => {
                deletedTables.push([String(prop), where]);
                return { count: 1 };
              },
            };
          },
        },
      );
      return fn(tx);
    },
  });

  const adminUser = { id: "u-admin", email: "admin@x.vn", role: "ADMIN", status: "ACTIVE", password_hash: "h" };
  await assert.rejects(
    deleteAccount({ userId: "u-admin", confirmEmail: "admin@x.vn" }, makeDb(adminUser)),
    (err) => err.statusCode === 422,
  );

  const member = { id: "u-1", email: "user@x.vn", role: "USER", status: "ACTIVE", password_hash: "hash" };
  await assert.rejects(
    deleteAccount({ userId: "u-1", confirmEmail: "wrong@x.vn" }, makeDb(member)),
    (err) => err.statusCode === 422,
  );

  await assert.rejects(
    deleteAccount(
      { userId: "u-1", confirmEmail: "user@x.vn", password: "wrong" },
      makeDb(member),
      async () => false,
    ),
    (err) => err.statusCode === 400,
  );

  await assert.rejects(
    deleteAccount({ userId: "u-1", confirmEmail: "user@x.vn" }, makeDb(member, 2)),
    (err) => err.statusCode === 409,
  );

  // Google-only user (no password supplied)
  deletedTables.length = 0;
  const googleRes = await deleteAccount(
    { userId: "u-1", confirmEmail: "USER@x.vn" },
    makeDb(member, 0),
  );
  assert.deepEqual(googleRes, { deleted: true, email: "user@x.vn" });
  assert.ok(deletedTables.some(([table]) => table === "membership_interests"));
  assert.ok(deletedTables.some(([table]) => table === "refresh_tokens"));
  assert.ok(deletedTables.some(([table]) => table === "family_trees"));
  assert.ok(deletedTables.some(([table]) => table === "users"));

  // Password-verified delete
  deletedTables.length = 0;
  const passRes = await deleteAccount(
    { userId: "u-1", confirmEmail: "user@x.vn", password: "correct-password" },
    makeDb(member, 0),
    async (plain, hash) => plain === "correct-password" && hash === "hash",
  );
  assert.equal(passRes.deleted, true);
  assert.ok(deletedTables.some(([table]) => table === "users"));
});

test("evaluateProductionReadiness catches misconfigurations and never leaks secrets", () => {
  const bad = evaluateProductionReadiness({
    NODE_ENV: "development",
    JWT_ACCESS_SECRET: "replace-with-short",
    PRIVATE_DATA_KEY: "not-hex",
    DATABASE_URL: "postgresql://localhost:5432/app",
    APP_BASE_URL: "http://localhost:3000",
    CORS_ORIGINS: "https://*.example.com",
    READING_AI_ENABLED: "true",
    READING_AI_DAILY_ATTEMPTS: "0",
    GEMINI_MODEL: "gemini-2.5-flash",
    MEMBERSHIP_SALES_ENABLED: "true",
    SEPAY_ENV: "sandbox",
  });
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.length >= 7);
  assert.ok(bad.warnings.some((w) => w.includes("gemini-2.5-flash")));
  assert.equal(JSON.stringify(bad).includes("replace-with-short"), false);

  const superSecret = "s".repeat(48);
  const ipnSecret = "i".repeat(36);
  const good = evaluateProductionReadiness({
    NODE_ENV: "production",
    JWT_ACCESS_SECRET: superSecret,
    PRIVATE_DATA_KEY: "a".repeat(64),
    DATABASE_URL: "postgresql://user:pass@db.example.com:5432/prod?sslmode=verify-full",
    DATABASE_SSL_ROOT_CERT: "/etc/ssl/certs/ca.pem",
    APP_BASE_URL: "https://tinlamtamlinh.vn",
    CORS_ORIGINS: "https://tinlamtamlinh.vn",
    SMTP_HOST: "smtp.resend.com",
    SMTP_PORT: "465",
    SMTP_USER: "resend",
    SMTP_PASS: "smtp-secret-value",
    SMTP_FROM_EMAIL: "noreply@tinlamtamlinh.vn",
    READING_AI_ENABLED: "true",
    READING_AI_DAILY_ATTEMPTS: "100",
    GEMINI_API_KEY: "gem-secret-value",
    GEMINI_MODEL: "gemini-3.8-flash",
    MEMBERSHIP_SALES_ENABLED: "true",
    SEPAY_ENV: "production",
    SEPAY_MERCHANT_ID: "SP-LIVE-123",
    SEPAY_SECRET_KEY: "sepay-live-secret",
    SEPAY_IPN_SECRET: ipnSecret,
  });
  assert.equal(good.ok, true);
  assert.equal(good.errors.length, 0);
  assert.equal(good.warnings.length, 0);
  const serialized = JSON.stringify(good);
  assert.equal(serialized.includes(superSecret), false);
  assert.equal(serialized.includes(ipnSecret), false);
  assert.equal(serialized.includes("smtp-secret-value"), false);
  assert.equal(serialized.includes("sepay-live-secret"), false);
});

const path = require("node:path");
const dotenv = require("dotenv");

function isHttpsProductionOrigin(raw, allowPath = false) {
  if (typeof raw !== "string" || !raw.trim()) return false;
  try {
    const url = new URL(raw.trim());
    if (url.protocol !== "https:") return false;
    if (["localhost", "127.0.0.1", "::1"].includes(url.hostname)) return false;
    if (url.hostname.includes("*")) return false;
    if (!allowPath && url.pathname !== "/" && url.pathname !== "") return false;
    return true;
  } catch {
    return false;
  }
}

function isProductionPostgresUrl(raw) {
  if (typeof raw !== "string" || !raw.trim()) return false;
  try {
    const url = new URL(raw.trim());
    if (!["postgres:", "postgresql:"].includes(url.protocol)) return false;
    if (!url.hostname) return false;
    if (["localhost", "127.0.0.1", "::1"].includes(url.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Validate production environment readiness without ever printing secret values.
 */
function evaluateProductionReadiness(inputEnv = process.env) {
  const errors = [];
  const warnings = [];
  const checks = [];

  const record = (name, ok, detail) => {
    checks.push({ name, ok, detail });
    if (!ok) errors.push(`${name}: ${detail}`);
  };

  record(
    "NODE_ENV",
    inputEnv.NODE_ENV === "production",
    inputEnv.NODE_ENV === "production"
      ? "production"
      : "Cần đặt NODE_ENV=production trước khi phát hành thật.",
  );

  const jwtSecret = typeof inputEnv.JWT_ACCESS_SECRET === "string" ? inputEnv.JWT_ACCESS_SECRET : "";
  const jwtOk =
    jwtSecret.length >= 32 &&
    jwtSecret.trim() === jwtSecret &&
    !/replace-with/i.test(jwtSecret);
  record(
    "JWT_ACCESS_SECRET",
    jwtOk,
    jwtOk ? "configured (>= 32 chars)" : "Thiếu hoặc quá ngắn (< 32 ký tự) hoặc đang dùng chuỗi mẫu.",
  );

  const privateKey = typeof inputEnv.PRIVATE_DATA_KEY === "string" ? inputEnv.PRIVATE_DATA_KEY : "";
  const privateKeyOk = /^[a-f0-9]{64}$/i.test(privateKey);
  record(
    "PRIVATE_DATA_KEY",
    privateKeyOk,
    privateKeyOk ? "configured (64 hex chars)" : "Bắt buộc 32 byte mã hóa dạng 64 ký tự hex.",
  );

  const dbOk = isProductionPostgresUrl(inputEnv.DATABASE_URL);
  record(
    "DATABASE_URL",
    dbOk,
    dbOk
      ? "remote PostgreSQL configured"
      : "DATABASE_URL phải là PostgreSQL URL hợp lệ và không trỏ localhost.",
  );
  if (dbOk && !String(inputEnv.DATABASE_SSL_ROOT_CERT || "").trim()) {
    warnings.push("DATABASE_SSL_ROOT_CERT chưa được thiết lập — hãy đảm bảo kết nối PostgreSQL dùng CA tin cậy.");
  }

  const appUrlOk = isHttpsProductionOrigin(inputEnv.APP_BASE_URL);
  record(
    "APP_BASE_URL",
    appUrlOk,
    appUrlOk
      ? "HTTPS origin configured"
      : "APP_BASE_URL phải là origin HTTPS công khai (không localhost, không path).",
  );

  const corsList = String(inputEnv.CORS_ORIGINS || "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const corsOk = corsList.length > 0 && corsList.every((entry) => isHttpsProductionOrigin(entry));
  record(
    "CORS_ORIGINS",
    corsOk,
    corsOk
      ? `${corsList.length} HTTPS origin(s) configured`
      : "CORS_ORIGINS phải gồm các origin HTTPS công khai hợp lệ (không wildcard, không localhost).",
  );

  const smtpReady =
    Boolean(String(inputEnv.SMTP_HOST || "").trim()) &&
    Number(inputEnv.SMTP_PORT) > 0 &&
    Boolean(String(inputEnv.SMTP_USER || "").trim()) &&
    Boolean(String(inputEnv.SMTP_PASS || "").trim()) &&
    Boolean(String(inputEnv.SMTP_FROM_EMAIL || "").trim());
  record(
    "SMTP",
    smtpReady,
    smtpReady
      ? "SMTP credentials configured"
      : "Thiếu một hoặc nhiều biến SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS / SMTP_FROM_EMAIL.",
  );

  const readingAiEnabled = inputEnv.READING_AI_ENABLED === "true";
  const dailyAttempts = Number(inputEnv.READING_AI_DAILY_ATTEMPTS || 0);
  const hasAiKey =
    Boolean(String(inputEnv.GEMINI_API_KEY || "").trim()) ||
    Boolean(String(inputEnv.GROQ_API_KEY || "").trim());
  const geminiModel = String(inputEnv.GEMINI_MODEL || "gemini-3.8-flash");

  if (readingAiEnabled) {
    const aiOk = Number.isInteger(dailyAttempts) && dailyAttempts > 0 && hasAiKey;
    record(
      "READING_AI",
      aiOk,
      aiOk
        ? `enabled (daily cap: ${dailyAttempts})`
        : "Khi READING_AI_ENABLED=true cần READING_AI_DAILY_ATTEMPTS > 0 và ít nhất GEMINI_API_KEY hoặc GROQ_API_KEY.",
    );
  } else {
    checks.push({ name: "READING_AI", ok: true, detail: "disabled (fail-closed)" });
  }

  if (geminiModel.startsWith("gemini-2.5-")) {
    warnings.push(`GEMINI_MODEL đang đặt là "${geminiModel}" (thế hệ cũ/ngừng hỗ trợ) — khuyến nghị dùng gemini-3.8-flash.`);
  }

  const membershipSales = inputEnv.MEMBERSHIP_SALES_ENABLED === "true";
  const digitalSales = inputEnv.DIGITAL_SALES_ENABLED === "true";
  if (membershipSales || digitalSales) {
    const sepayEnvOk = inputEnv.SEPAY_ENV === "production";
    const sepayCredsOk =
      Boolean(String(inputEnv.SEPAY_MERCHANT_ID || "").trim()) &&
      Boolean(String(inputEnv.SEPAY_SECRET_KEY || "").trim()) &&
      String(inputEnv.SEPAY_IPN_SECRET || "").length >= 32;
    record(
      "SEPAY_PRODUCTION",
      sepayEnvOk && sepayCredsOk,
      sepayEnvOk && sepayCredsOk
        ? "SePay production credentials configured"
        : "Khi mở bán cần SEPAY_ENV=production, SEPAY_MERCHANT_ID, SEPAY_SECRET_KEY và SEPAY_IPN_SECRET >= 32 ký tự.",
    );
  } else {
    checks.push({ name: "SEPAY_PRODUCTION", ok: true, detail: "sales disabled" });
  }

  if (inputEnv.WEB_PUSH_ENABLED === "true") {
    const pushOk =
      Boolean(String(inputEnv.VAPID_SUBJECT || "").trim()) &&
      Boolean(String(inputEnv.VAPID_PUBLIC_KEY || "").trim()) &&
      Boolean(String(inputEnv.VAPID_PRIVATE_KEY || "").trim());
    record(
      "WEB_PUSH",
      pushOk,
      pushOk
        ? "VAPID credentials configured"
        : "Khi WEB_PUSH_ENABLED=true cần đủ VAPID_SUBJECT, VAPID_PUBLIC_KEY và VAPID_PRIVATE_KEY.",
    );
  } else {
    checks.push({ name: "WEB_PUSH", ok: true, detail: "disabled" });
  }

  checks.push({
    name: "REMINDER_JOBS",
    ok: true,
    detail: `LUNAR=${inputEnv.LUNAR_REMINDERS_ENABLED === "true"}, MEMORIAL=${inputEnv.MEMORIAL_REMINDERS_ENABLED === "true"}`,
  });

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    checks,
  };
}

if (require.main === module) {
  dotenv.config({ path: path.resolve(__dirname, "../.env") });
  const report = evaluateProductionReadiness(process.env);
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.ok ? 0 : 1);
}

module.exports = { evaluateProductionReadiness };

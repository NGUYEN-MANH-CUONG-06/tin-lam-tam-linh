const path = require("node:path");
const { z } = require("zod");
const { durationToMilliseconds } = require("../utils/token");

require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

const emptyToUndefined = (value) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;
const optionalString = z.preprocess(emptyToUndefined, z.string().optional());

function isPostgresConnectionUrl(value) {
  if (!/^postgres(?:ql)?:\/\//i.test(value) || /[\s\\#]/.test(value)) {
    return false;
  }

  try {
    const url = new URL(value);

    return (
      ["postgres:", "postgresql:"].includes(url.protocol) &&
      Boolean(url.hostname)
    );
  } catch {
    return false;
  }
}

const tokenDuration = z
  .string()
  .trim()
  .max(100)
  .refine((value) => {
    try {
      const ms = durationToMilliseconds(value);

      return (
        ms > 0 &&
        Number.isSafeInteger(ms) &&
        Number.isFinite(new Date(Date.now() + ms).getTime())
      );
    } catch {
      return false;
    }
  }, "Expected a positive duration such as 15m or 30d");

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "test", "production"])
      .default("development"),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    DATABASE_URL: z
      .string()
      .trim()
      .min(1, "DATABASE_URL is required")
      .refine(
        isPostgresConnectionUrl,
        "DATABASE_URL must be a valid PostgreSQL connection URL",
      ),
    DATABASE_SSL_ROOT_CERT: optionalString,
    JWT_ACCESS_SECRET: z
      .string()
      .min(16, "JWT_ACCESS_SECRET must contain at least 16 characters")
      .refine(
        (value) => value.trim() === value,
        "JWT_ACCESS_SECRET must not contain leading or trailing whitespace",
      ),
    JWT_ACCESS_EXPIRES_IN: tokenDuration.default("15m"),
    JWT_REFRESH_EXPIRES_IN: tokenDuration.default("30d"),
    GOOGLE_CLIENT_ID: optionalString,
    READING_AI_ENABLED: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
    READING_AI_DAILY_ATTEMPTS: z.string().regex(/^(0|[1-9][0-9]{0,9})$/)
      .default("0").transform(Number).refine(n => n <= 2147483647),
    GEMINI_API_KEY: optionalString,
    GEMINI_FALLBACK_MODEL: optionalString,
    GROQ_API_KEY: optionalString,
    GROQ_MODEL: z.string().default("openai/gpt-oss-20b"),
    XIN_XAM_CATALOG_TYPE: z.preprocess(
      emptyToUndefined,
      z.string().trim().max(100).optional(),
    ),
    PRIVATE_DATA_KEY: z.preprocess(
      (value) => (value === "" ? undefined : value),
      z
        .string()
        .regex(
          /^[a-f0-9]{64}$/i,
          "PRIVATE_DATA_KEY must be 32 bytes encoded as 64 hexadecimal characters",
        )
        .optional(),
    ),
    SMTP_HOST: z.preprocess(
      emptyToUndefined,
      z.string().default("smtp.gmail.com"),
    ),
    SMTP_PORT: z.preprocess(
      emptyToUndefined,
      z.coerce.number().int().min(1).max(65535).default(465),
    ),
    SMTP_USER: z.preprocess(
      emptyToUndefined,
      z.string().trim().min(1).max(255).optional(),
    ),
    SMTP_PASS: optionalString,
    SMTP_FROM_EMAIL: z.preprocess(
      emptyToUndefined,
      z.string().email().optional(),
    ),
    APP_BASE_URL: z.string().url().default("http://localhost:3000"),
    GEMINI_MODEL: z.string().default("gemini-3.8-flash"),
    MEMBERSHIP_SALES_ENABLED: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
    DIGITAL_SALES_ENABLED: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
    SEPAY_ENV: z.enum(["sandbox", "production"]).default("sandbox"),
    SEPAY_MERCHANT_ID: optionalString,
    SEPAY_SECRET_KEY: optionalString,
    SEPAY_IPN_SECRET: optionalString,
    VNPAY_TMN_CODE: optionalString,
    VNPAY_HASH_SECRET: optionalString,
    VNPAY_PAYMENT_URL: z.preprocess(
      emptyToUndefined,
      z
        .string()
        .url()
        .default("https://sandbox.vnpayment.vn/paymentv2/vpcpay.html"),
    ),
    VNPAY_RETURN_URL: z.preprocess(
      emptyToUndefined,
      z.string().url().optional(),
    ),
    WEB_PUSH_ENABLED: z.enum(["true","false"]).default("false"),
    LUNAR_REMINDERS_ENABLED: z.enum(["true", "false"]).default("false"),
    MEMORIAL_REMINDERS_ENABLED: z.enum(["true", "false"]).default("false"),
    VAPID_SUBJECT: optionalString,
    VAPID_PUBLIC_KEY: optionalString,
    VAPID_PRIVATE_KEY: optionalString,
    SCHOOL_SUPPORT_NAME: optionalString,
    SCHOOL_SUPPORT_PHONE: optionalString,
    SCHOOL_SUPPORT_SOURCE: optionalString,
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(60_000),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
    CORS_ORIGINS: z
      .string()
      .default("http://localhost:3000,http://localhost:5173"),
    LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  })
  .superRefine((value, context) => {
    // Production frontend origin validation
    if (value.NODE_ENV === "production") {
      const checkOrigin = (raw, key) => {
        try {
          const url = new URL(raw);
          const host = url.hostname.replace(/\.$/, "");

          if (
            url.protocol === "https:" &&
            !host.includes("*") &&
            !/(^|\.)localhost$|^127\.|^0\.0\.0\.0$|^\[::1?\]$/.test(host) &&
            (raw === url.origin ||
              (key === "APP_BASE_URL" && raw === url.origin + "/"))
          ) {
            return;
          }
        } catch {
          // Invalid URLs are reported below.
        }

        context.addIssue({
          code: "custom",
          path: [key],
          message: "Use an HTTPS origin without localhost, wildcards or paths",
        });
      };

      checkOrigin(value.APP_BASE_URL, "APP_BASE_URL");

      for (const entry of value.CORS_ORIGINS.split(",")) {
        checkOrigin(entry.trim(), "CORS_ORIGINS");
      }
    }

    if (value.NODE_ENV === "production" && !value.PRIVATE_DATA_KEY) {
      context.addIssue({
        code: "custom",
        path: ["PRIVATE_DATA_KEY"],
        message: "PRIVATE_DATA_KEY is required in production",
      });
    }
    if (
      value.NODE_ENV === "production" &&
      value.JWT_ACCESS_SECRET.length < 32
    ) {
      context.addIssue({
        code: "custom",
        path: ["JWT_ACCESS_SECRET"],
        message:
          "JWT_ACCESS_SECRET must contain at least 32 characters in production",
      });
    }
  });

const result = envSchema.safeParse(process.env);

if (!result.success) {
  const details = result.error.issues
    .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
    .join("; ");
  throw new Error(`Invalid environment configuration: ${details}`);
}

module.exports = Object.freeze(result.data);

const test = require("node:test");
const assert = require("node:assert/strict");
const dotenv = require("dotenv");

const envFile = require.resolve("../src/config/env");

const baseEnv = {
  NODE_ENV: "test",
  DATABASE_URL: "postgresql://localhost:5432/test",
  JWT_ACCESS_SECRET: "a".repeat(48),
};

function loadEnv(t, overrides = {}) {
  const originalEnv = process.env;
  const originalModule = require.cache[envFile];

  t.mock.method(dotenv, "config", () => ({
    parsed: {},
  }));

  try {
    process.env = {
      ...baseEnv,
      ...overrides,
    };

    delete require.cache[envFile];

    return require(envFile);
  } finally {
    process.env = originalEnv;

    delete require.cache[envFile];

    if (originalModule) {
      require.cache[envFile] = originalModule;
    }
  }
}

const fields = [
  ["JWT_ACCESS_EXPIRES_IN", "15m"],
  ["JWT_REFRESH_EXPIRES_IN", "30d"],
];

const validDurations = ["1s", "15m", "1h", "30d", "60s", "2H"];

const invalidDurations = [
  "",
  "   ",
  "0s",
  "0m",
  "0h",
  "0d",
  "-1h",
  "900",
  "1.5h",
  "invalid-time",
  "10years",
  "999999999999999d",
  "100000000d",
];

for (const [field, defaultValue] of fields) {
  test(`${field} uses its default value`, (t) => {
    const env = loadEnv(t);

    assert.equal(env[field], defaultValue);
  });

  for (const value of validDurations) {
    test(`${field} accepts ${value}`, (t) => {
      const env = loadEnv(t, {
        [field]: value,
      });

      assert.equal(env[field], value);
    });
  }

  for (const value of invalidDurations) {
    test(`${field} rejects ${JSON.stringify(value)}`, (t) => {
      assert.throws(
        () => loadEnv(t, { [field]: value }),
        (error) => {
          assert.match(error.message, /Invalid environment configuration/);

          assert.ok(error.message.includes(`${field}:`));

          return true;
        },
      );
    });
  }

  test(`${field} trims surrounding whitespace`, (t) => {
    const env = loadEnv(t, {
      [field]: "  15m  ",
    });

    assert.equal(env[field], "15m");
  });
}
// ============================================================
// JWT access secret validation
// ============================================================

const productionEnv = {
  NODE_ENV: "production",
  PRIVATE_DATA_KEY: "b".repeat(64),
  APP_BASE_URL: "https://example.com",
  CORS_ORIGINS: "https://example.com",
};

function expectInvalidEnv(t, overrides, field) {
  assert.throws(
    () => loadEnv(t, overrides),
    (error) => {
      assert.match(error.message, /Invalid environment configuration/);

      assert.ok(
        error.message.includes(`${field}:`),
        `Expected validation error for ${field}`,
      );

      return true;
    },
  );
}

const jwtSecretCases = [
  ["production accepts 48 characters", "production", "a".repeat(48), true],

  ["production accepts 32 characters", "production", "a".repeat(32), true],

  ["production rejects 31 characters", "production", "a".repeat(31), false],

  ["development accepts 16 characters", "development", "a".repeat(16), true],

  ["development rejects 15 characters", "development", "a".repeat(15), false],

  ["test accepts 16 characters", "test", "a".repeat(16), true],

  ["rejects whitespace only", "production", " ".repeat(40), false],

  ["rejects leading whitespace", "production", " " + "a".repeat(48), false],

  ["rejects trailing whitespace", "production", "a".repeat(48) + " ", false],

  ["rejects trailing newline", "production", "a".repeat(48) + "\n", false],

  ["rejects empty secret", "production", "", false],

  ["rejects missing secret", "production", undefined, false],
];

for (const [name, mode, secret, valid] of jwtSecretCases) {
  test(`JWT_ACCESS_SECRET ${name}`, (t) => {
    const overrides = {
      ...productionEnv,
      NODE_ENV: mode,
      JWT_ACCESS_SECRET: secret,
    };

    if (valid) {
      const env = loadEnv(t, overrides);

      assert.equal(env.JWT_ACCESS_SECRET, secret);
      return;
    }

    expectInvalidEnv(t, overrides, "JWT_ACCESS_SECRET");
  });
}
// ============================================================
// PostgreSQL connection URL validation
// ============================================================

const validDatabaseUrls = [
  ["PostgreSQL standard URL", "postgresql://user:pass@example.com/db"],
  ["Postgres protocol", "postgres://example.com/db"],
  ["Localhost", "postgresql://localhost:5432/db"],
  ["IPv4 address", "postgresql://127.0.0.1:5432/db"],
  ["IPv6 address", "postgresql://[::1]:5432/db"],
  ["SSL parameters", "postgresql://example.com/db?sslmode=verify-full"],
  ["URL encoded password", "postgresql://user:p%40ss%23@example.com/db"],
  [
    "Multiple connection parameters",
    "postgresql://example.com/db?schema=public&connect_timeout=10",
  ],
];

const invalidDatabaseUrls = [
  ["invalid format", "invalid-database-url"],
  ["HTTP protocol", "http://example.com/db"],
  ["HTTPS protocol", "https://example.com/db"],
  ["MySQL protocol", "mysql://example.com/db"],
  ["missing hostname", "postgresql:///db"],
  ["invalid port", "postgresql://localhost:99999/db"],
  ["internal whitespace", "postgresql://example.com/my db"],
  ["URL fragment", "postgresql://example.com/db#test"],
  ["empty value", ""],
  ["whitespace only", "   "],
  ["missing value", undefined],
  ["backslash", "postgresql://example.com/db\\test"],
];

for (const [name, url] of validDatabaseUrls) {
  test(`DATABASE_URL accepts ${name}`, (t) => {
    const env = loadEnv(t, {
      DATABASE_URL: url,
    });

    assert.equal(env.DATABASE_URL, url);
  });
}

for (const [name, url] of invalidDatabaseUrls) {
  test(`DATABASE_URL rejects ${name}`, (t) => {
    expectInvalidEnv(
      t,
      {
        DATABASE_URL: url,
      },
      "DATABASE_URL",
    );
  });
}
// ============================================================
// Production environment and CORS validation
// ============================================================

test("Production accepts valid configuration", (t) => {
  const env = loadEnv(t, productionEnv);

  assert.equal(env.NODE_ENV, "production");
  assert.equal(env.APP_BASE_URL, "https://example.com");
  assert.equal(env.CORS_ORIGINS, "https://example.com");
});

test("Production accepts multiple HTTPS origins", (t) => {
  const origins = "https://example.com,https://admin.example.com";

  const env = loadEnv(t, {
    ...productionEnv,
    CORS_ORIGINS: origins,
  });

  assert.equal(env.CORS_ORIGINS, origins);
});

test("Production accepts trailing slash in APP_BASE_URL", (t) => {
  const env = loadEnv(t, {
    ...productionEnv,
    APP_BASE_URL: "https://example.com/",
  });

  assert.equal(env.APP_BASE_URL, "https://example.com/");
});

test("Development accepts localhost", (t) => {
  const env = loadEnv(t, {
    NODE_ENV: "development",
    APP_BASE_URL: "http://localhost:3000",
    CORS_ORIGINS: "http://localhost:3000",
  });

  assert.equal(env.NODE_ENV, "development");
});

const invalidProductionCases = [
  ["missing private data key", "PRIVATE_DATA_KEY", undefined],
  ["invalid private data key", "PRIVATE_DATA_KEY", "invalid-key"],
  ["HTTP frontend URL", "APP_BASE_URL", "http://example.com"],
  ["localhost frontend URL", "APP_BASE_URL", "https://localhost"],
  ["frontend URL containing path", "APP_BASE_URL", "https://example.com/login"],
  ["wildcard CORS", "CORS_ORIGINS", "https://*.example.com"],
  ["localhost CORS", "CORS_ORIGINS", "https://localhost"],
  ["CORS containing path", "CORS_ORIGINS", "https://example.com/login"],
  ["empty CORS entry", "CORS_ORIGINS", "https://example.com,"],
  [
    "mixed HTTP and HTTPS CORS",
    "CORS_ORIGINS",
    "https://example.com,http://admin.example.com",
  ],
];

for (const [name, field, value] of invalidProductionCases) {
  test(`Production rejects ${name}`, (t) => {
    expectInvalidEnv(
      t,
      {
        ...productionEnv,
        [field]: value,
      },
      field,
    );
  });
}
// ============================================================
// Server and SMTP port validation
// ============================================================

const portFields = ["PORT", "SMTP_PORT"];

const validPorts = ["1", "65535"];

const invalidPorts = ["0", "-1", "65536", "1.5"];

for (const field of portFields) {
  for (const value of validPorts) {
    test(`${field} accepts ${value}`, (t) => {
      const env = loadEnv(t, {
        [field]: value,
      });

      assert.equal(env[field], Number(value));
    });
  }

  for (const value of invalidPorts) {
    test(`${field} rejects ${value}`, (t) => {
      expectInvalidEnv(
        t,
        {
          [field]: value,
        },
        field,
      );
    });
  }
}

test("SMTP_USER accepts non-email provider usernames such as apikey and resend", (t) => {
  for (const user of ["apikey", "resend"]) {
    const env = loadEnv(t, {
      SMTP_USER: user,
    });
    assert.equal(env.SMTP_USER, user);
  }
});

test("reminder background job flags default to false", (t) => {
  const env = loadEnv(t, {});
  assert.equal(env.LUNAR_REMINDERS_ENABLED, "false");
  assert.equal(env.MEMORIAL_REMINDERS_ENABLED, "false");
});

test("AI model defaults and production AI gate are valid and fail-closed", (t) => {
  const env = loadEnv(t, {});
  assert.equal(env.GEMINI_MODEL, "gemini-3.8-flash");
  assert.equal(env.GROQ_MODEL, "openai/gpt-oss-20b");
  assert.equal(env.READING_AI_ENABLED, false);
  assert.equal(env.READING_AI_DAILY_ATTEMPTS, 0);

  const enabledEnv = loadEnv(t, {
    READING_AI_ENABLED: "true",
    READING_AI_DAILY_ATTEMPTS: "25",
  });
  assert.equal(enabledEnv.READING_AI_ENABLED, true);
  assert.equal(enabledEnv.READING_AI_DAILY_ATTEMPTS, 25);
});

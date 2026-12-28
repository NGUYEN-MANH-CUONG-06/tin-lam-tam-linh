const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

process.env.NODE_ENV = "test";
process.env.DATABASE_URL ||= "postgresql://test:test@127.0.0.1:5432/test";
process.env.JWT_ACCESS_SECRET ||= "unit-test-only-access-secret-32chars";

const { isProductionReadingBlocked } = require("../src/services/fortune-interpretation.service");
const { callYearlyAiProvider, parseGroqYearlyReading } = require("../src/services/horoscope.service");

const validSections = {
  sections: [
    {
      title: "Học tập và công việc",
      body: "Hãy dành thời gian rà soát lại các mục tiêu ngắn hạn và chọn một bước nhỏ vừa sức.",
    },
    {
      title: "Quan hệ",
      body: "Lắng nghe chân thành và chia sẻ rõ ràng giúp giảm bớt hiểu lầm trong gia đình.",
    },
    {
      title: "Chăm sóc bản thân",
      body: "Duy trì giờ giấc nghỉ ngơi đều đặn để giữ tinh thần tỉnh táo suốt cả năm.",
    },
  ],
};

const geminiOk = (payload = validSections) => ({
  ok: true,
  status: 200,
  json: async () => ({
    candidates: [{ content: { parts: [{ text: JSON.stringify(payload) }] } }],
  }),
});

const groqOk = (payload = validSections) => ({
  ok: true,
  status: 200,
  json: async () => ({
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify(payload) } }],
  }),
});

test("isProductionReadingBlocked stays fail-closed unless both flag and daily budget are enabled", () => {
  assert.equal(
    isProductionReadingBlocked({ NODE_ENV: "development", READING_AI_ENABLED: false, READING_AI_DAILY_ATTEMPTS: 0 }),
    false,
  );
  assert.equal(
    isProductionReadingBlocked({ NODE_ENV: "production", READING_AI_ENABLED: false, READING_AI_DAILY_ATTEMPTS: 100 }),
    true,
  );
  assert.equal(
    isProductionReadingBlocked({ NODE_ENV: "production", READING_AI_ENABLED: true, READING_AI_DAILY_ATTEMPTS: 0 }),
    true,
  );
  assert.equal(
    isProductionReadingBlocked({ NODE_ENV: "production", READING_AI_ENABLED: true, READING_AI_DAILY_ATTEMPTS: 50 }),
    false,
  );
});

test("callYearlyAiProvider succeeds on primary Gemini model", async () => {
  const result = await callYearlyAiProvider({
    prompt: "test prompt",
    apiKey: "gem-key",
    model: "gemini-3.8-flash",
    fetchImpl: async () => geminiOk(),
  });
  assert.equal(result.provider, "gemini");
  assert.equal(result.model, "gemini-3.8-flash");
  assert.equal(result.reading.sections.length, 3);
});

test("callYearlyAiProvider falls back to GEMINI_FALLBACK_MODEL on primary 5xx", async () => {
  const urls = [];
  const result = await callYearlyAiProvider({
    prompt: "test prompt",
    apiKey: "gem-key",
    model: "gemini-3.8-flash",
    fallbackModel: "gemini-3.5-flash-lite",
    fetchImpl: async (url) => {
      urls.push(url);
      if (url.includes("gemini-3.8-flash:")) {
        return { ok: false, status: 503, json: async () => ({}) };
      }
      return geminiOk();
    },
  });
  assert.equal(result.provider, "gemini");
  assert.equal(result.model, "gemini-3.5-flash-lite");
  assert.equal(urls.length, 2);
});

test("callYearlyAiProvider falls back to Groq strict json_schema on Gemini 429 or repeated 5xx", async () => {
  let groqBody = null;
  const result429 = await callYearlyAiProvider({
    prompt: "test prompt",
    apiKey: "gem-key",
    model: "gemini-3.8-flash",
    groqKey: "groq-key",
    groqModel: "openai/gpt-oss-20b",
    fetchImpl: async (url, init) => {
      if (url.includes("generativelanguage")) {
        return { ok: false, status: 429, json: async () => ({}) };
      }
      groqBody = JSON.parse(init.body);
      return groqOk();
    },
  });
  assert.equal(result429.provider, "groq");
  assert.equal(result429.model, "openai/gpt-oss-20b");
  assert.equal(groqBody.response_format.type, "json_schema");
  assert.equal(groqBody.response_format.json_schema.strict, true);

  let calls = 0;
  const result5xx = await callYearlyAiProvider({
    prompt: "test prompt",
    apiKey: "gem-key",
    model: "gemini-3.8-flash",
    fallbackModel: "gemini-3.5-flash-lite",
    groqKey: "groq-key",
    groqModel: "openai/gpt-oss-20b",
    fetchImpl: async (url) => {
      calls += 1;
      if (url.includes("generativelanguage")) {
        return { ok: false, status: 503, json: async () => ({}) };
      }
      return groqOk();
    },
  });
  assert.equal(calls, 3);
  assert.equal(result5xx.provider, "groq");
});

test("callYearlyAiProvider calls Groq directly when only GROQ_API_KEY is configured", async () => {
  const result = await callYearlyAiProvider({
    prompt: "test prompt",
    apiKey: "",
    groqKey: "groq-key",
    groqModel: "openai/gpt-oss-20b",
    fetchImpl: async (url) => {
      assert.equal(url, "https://api.groq.com/openai/v1/chat/completions");
      return groqOk();
    },
  });
  assert.equal(result.provider, "groq");
  assert.equal(result.model, "openai/gpt-oss-20b");
});

test("callYearlyAiProvider respects DISABLED and LIMIT budget responses without calling provider", async () => {
  let called = 0;
  await assert.rejects(
    callYearlyAiProvider({
      prompt: "test",
      apiKey: "gem-key",
      reserveAttempt: async () => "DISABLED",
      fetchImpl: async () => {
        called += 1;
        return geminiOk();
      },
    }),
    (e) => e.statusCode === 503 && e.errors?.[0]?.code === "READING_BUDGET_DISABLED",
  );
  await assert.rejects(
    callYearlyAiProvider({
      prompt: "test",
      apiKey: "gem-key",
      reserveAttempt: async () => false,
      fetchImpl: async () => {
        called += 1;
        return geminiOk();
      },
    }),
    (e) => e.statusCode === 503 && e.errors?.[0]?.code === "READING_BUDGET_LIMIT",
  );
  assert.equal(called, 0);
});

test("callYearlyAiProvider rejects forbidden claims returned by Groq", async () => {
  const unsafe = {
    sections: [
      {
        title: "Cảnh báo",
        body: "Bạn chắc chắn sẽ gặp tai nạn đẫm máu nếu không giải hạn tiền triệu ngay.",
      },
      ...validSections.sections.slice(1),
    ],
  };
  assert.equal(
    parseGroqYearlyReading({ choices: [{ finish_reason: "stop", message: { content: JSON.stringify(unsafe) } }] }),
    null,
  );
  await assert.rejects(
    callYearlyAiProvider({
      prompt: "test",
      apiKey: "",
      groqKey: "groq-key",
      groqModel: "openai/gpt-oss-20b",
      fetchImpl: async () => groqOk(unsafe),
    }),
    (e) => e.statusCode === 503,
  );
});

test("all /images/... paths in content.seed.js and verifiedImageRegistry.json exist in FE/public", () => {
  const root = path.resolve(__dirname, "../..");
  const seedText = fs.readFileSync(path.join(root, "BE/prisma/seed/content.seed.js"), "utf8");
  const seedImages = [...seedText.matchAll(/\/images\/[a-zA-Z0-9._/-]+/g)].map((m) => m[0]);
  assert.ok(seedImages.length > 0);
  for (const rel of seedImages) {
    assert.ok(fs.existsSync(path.join(root, "FE/public", rel)), `Missing seed image: ${rel}`);
  }

  const registry = JSON.parse(
    fs.readFileSync(path.join(root, "FE/src/data/verifiedImageRegistry.json"), "utf8"),
  );
  assert.equal(registry.length, 20);
  for (const entry of registry) {
    assert.ok(
      fs.existsSync(path.join(root, "FE/public", entry.publicPath)),
      `Missing registry image: ${entry.publicPath}`,
    );
  }
});

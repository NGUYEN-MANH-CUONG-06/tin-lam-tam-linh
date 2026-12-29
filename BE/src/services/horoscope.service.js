const env = require("../config/env");
const prisma = require("../config/prisma");
const { getMembership } = require("./payment.service");
const { reserveProviderAttempt } = require("./reading-budget");
const ApiError = require("../utils/api-error");
const { FORBIDDEN_CLAIMS } = require("./ai.service");

const YEARLY_JSON_SCHEMA = {
  type: "object",
  properties: {
    sections: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          body: { type: "string" },
        },
        required: ["title", "body"],
        additionalProperties: false,
      },
    },
  },
  required: ["sections"],
  additionalProperties: false,
};

const YEARLY_DISCLAIMER =
  "Diễn giải AI để tự suy ngẫm theo năm; không phải lá số tử vi được tính toán hay dự báo chắc chắn tương lai.";

function validateYearlyObject(result) {
  if (!result || !Array.isArray(result.sections) || result.sections.length < 3 || result.sections.length > 8) {
    return null;
  }
  const invalid = result.sections.some(
    (section) =>
      typeof section?.title !== "string" ||
      typeof section?.body !== "string" ||
      !section.title.trim() ||
      section.title.length > 120 ||
      section.body.length < 30 ||
      section.body.length > 1500 ||
      FORBIDDEN_CLAIMS.test(`${section.title} ${section.body}`),
  );
  if (invalid) return null;
  return {
    sections: result.sections.map(({ title, body }) => ({ title, body })),
    disclaimer: YEARLY_DISCLAIMER,
  };
}

function parseYearlyReading(payload) {
  try {
    const raw = payload?.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("");
    return validateYearlyObject(JSON.parse(raw));
  } catch {
    return null;
  }
}

function parseGroqYearlyReading(payload) {
  try {
    const raw = payload?.choices?.[0]?.message?.content;
    if (typeof raw !== "string" || !raw.trim()) return null;
    if (payload?.choices?.[0]?.finish_reason === "length") return null;
    return validateYearlyObject(JSON.parse(raw));
  } catch {
    return null;
  }
}

function transientFailure(status, error) {
  if (Number.isFinite(status)) {
    return status === 408 || status === 429 || (status >= 500 && status < 600);
  }
  return (
    ["AbortError", "TimeoutError"].includes(error?.name) ||
    [
      "ECONNRESET",
      "ETIMEDOUT",
      "EAI_AGAIN",
      "ENOTFOUND",
      "ECONNREFUSED",
      "UND_ERR_CONNECT_TIMEOUT",
      "UND_ERR_SOCKET",
    ].includes(error?.cause?.code || error?.code) ||
    (error instanceof TypeError && error.message === "fetch failed")
  );
}

async function acquireBudgetSlot(reserveAttempt) {
  if (!reserveAttempt) return;
  let granted;
  try {
    granted = await reserveAttempt();
  } catch {
    throw new ApiError(503, "Dịch vụ diễn giải AI tạm thời gián đoạn.", [
      { code: "READING_BUDGET_UNAVAILABLE" },
    ]);
  }
  if (granted === "DISABLED") {
    throw new ApiError(503, "Tính năng luận giải AI đang tạm dừng.", [
      { code: "READING_BUDGET_DISABLED" },
    ]);
  }
  if (granted !== true) {
    throw new ApiError(503, "Dịch vụ luận giải AI đã đạt giới hạn trong ngày.", [
      { code: "READING_BUDGET_LIMIT" },
    ]);
  }
}

async function callYearlyAiProvider({
  prompt,
  apiKey = env.GEMINI_API_KEY,
  model = env.GEMINI_MODEL,
  fallbackModel = env.GEMINI_FALLBACK_MODEL,
  groqKey = env.GROQ_API_KEY,
  groqModel = env.GROQ_MODEL,
  fetchImpl = fetch,
  reserveAttempt = null,
  timeoutMs = 15_000,
  totalDeadlineMs = 24_000,
}) {
  if (!apiKey && !groqKey) {
    throw new ApiError(503, "Dịch vụ diễn giải AI chưa được cấu hình.");
  }

  const deadlineAt = Date.now() + Math.max(timeoutMs, totalDeadlineMs);
  const remainingTimeout = () => Math.max(1000, Math.min(timeoutMs, deadlineAt - Date.now()));

  const callGemini = async (requestedModel) => {
    await acquireBudgetSlot(reserveAttempt);
    let response;
    try {
      response = await fetchImpl(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(requestedModel)}:generateContent`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-goog-api-key": apiKey,
          },
          signal: AbortSignal.timeout(remainingTimeout()),
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json", temperature: 0.4, maxOutputTokens: 1800 },
          }),
        },
      );
    } catch (error) {
      return { ok: false, transient: transientFailure(undefined, error), busy: true };
    }
    if (!response.ok) {
      return {
        ok: false,
        status: response.status,
        transient: transientFailure(response.status),
        busy: false,
      };
    }
    let reading;
    try {
      reading = parseYearlyReading(await response.json());
    } catch {
      reading = null;
    }
    if (!reading) return { ok: false, invalid: true, transient: false };
    return { ok: true, reading, model: requestedModel, provider: "gemini" };
  };

  const callGroq = async () => {
    await acquireBudgetSlot(reserveAttempt);
    let response;
    try {
      response = await fetchImpl("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          Authorization: `Bearer ${groqKey}`,
        },
        signal: AbortSignal.timeout(remainingTimeout()),
        body: JSON.stringify({
          model: groqModel,
          messages: [
            {
              role: "system",
              content:
                "Bạn là công cụ gợi mở chiêm nghiệm văn hóa bằng tiếng Việt. Chỉ trả JSON hợp lệ theo schema được yêu cầu.",
            },
            { role: "user", content: prompt },
          ],
          response_format: {
            type: "json_schema",
            json_schema: {
              name: "yearly_reflection",
              strict: true,
              schema: YEARLY_JSON_SCHEMA,
            },
          },
          temperature: 0.4,
          max_completion_tokens: 1800,
        }),
      });
    } catch {
      throw new ApiError(503, "Dịch vụ AI đang bận, vui lòng thử lại sau.");
    }
    if (!response.ok) {
      throw new ApiError(503, "Dịch vụ AI tạm thời chưa sẵn sàng.");
    }
    let reading;
    try {
      reading = parseGroqYearlyReading(await response.json());
    } catch {
      reading = null;
    }
    if (!reading) {
      throw new ApiError(503, "Bản diễn giải chưa đạt kiểm tra nội dung. Vui lòng thử lại sau.");
    }
    return { reading, model: groqModel, provider: "groq" };
  };

  if (!apiKey) {
    return callGroq();
  }

  let outcome = await callGemini(model);
  if (outcome.ok) {
    return { reading: outcome.reading, model: outcome.model, provider: outcome.provider };
  }

  if (
    !outcome.invalid &&
    outcome.status >= 500 &&
    outcome.status < 600 &&
    fallbackModel &&
    fallbackModel !== model &&
    deadlineAt - Date.now() > 2500
  ) {
    outcome = await callGemini(fallbackModel);
    if (outcome.ok) {
      return { reading: outcome.reading, model: outcome.model, provider: outcome.provider };
    }
  }

  if ((outcome.transient || outcome.invalid) && groqKey && deadlineAt - Date.now() > 2500) {
    return callGroq();
  }

  if (outcome.invalid) {
    throw new ApiError(503, "Bản diễn giải chưa đạt kiểm tra nội dung. Vui lòng thử lại sau.");
  }
  if (outcome.busy) {
    throw new ApiError(503, "Dịch vụ AI đang bận, vui lòng thử lại sau.");
  }
  throw new ApiError(503, "Dịch vụ AI tạm thời chưa sẵn sàng.");
}

async function generateYearly(userId, input) {
  if (!(await getMembership(userId)).subscription) {
    throw new ApiError(403, "Cần hội viên Tâm An đang hoạt động để nhận diễn giải theo năm.");
  }
  if (!env.GEMINI_API_KEY && !env.GROQ_API_KEY) {
    throw new ApiError(503, "Dịch vụ diễn giải AI chưa được cấu hình.");
  }
  if (
    env.NODE_ENV === "production" &&
    (!env.READING_AI_ENABLED || env.READING_AI_DAILY_ATTEMPTS <= 0)
  ) {
    throw new ApiError(503, "Tính năng luận giải AI đang tạm dừng.", [
      { code: "READING_BUDGET_DISABLED" },
    ]);
  }
  const target = new Date(Date.UTC(input.year, 0, 1));
  // Provider-attempt quota includes failures; successful-reading quota is separate.
  const reservation = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;

    const staleBefore = new Date(Date.now() - 10 * 60 * 1000);

    await tx.horoscope_readings.updateMany({
      where: {
        user_id: userId,
        period_type: "YEARLY",
        status: "PENDING",
        created_at: {
          lt: staleBefore,
        },
      },
      data: {
        status: "FAILED",
        prompt_version: "yearly-reflection-expired",
      },
    });

    const windowStart = new Date(Date.now() - 86400000);
    const quota = { user_id: userId, period_type: "YEARLY", created_at: { gte: windowStart } };
    const attempts = await tx.horoscope_readings.count({
      where: quota,
    });

    if (attempts >= 5) {
      throw new ApiError(
        429,
        "Bạn đã dùng đủ 5 lượt gọi AI trong 24 giờ. Các lượt thất bại cũng được tính.",
      );
    }
    // Đếm trong một truy vấn để việc chuyển PENDING → SUCCEEDED
    // không làm một lượt bị bỏ sót giữa hai lần đếm.
    const occupied = await tx.horoscope_readings.count({
      where: {
        ...quota,
        status: {
          in: ["PENDING", "SUCCEEDED"],
        },
      },
    });

    if (occupied >= 3) {
      throw new ApiError(
        429,
        "Bạn đã nhận đủ hoặc đang xử lý đủ 3 bản diễn giải trong 24 giờ. Hãy đọc lại kết quả đã lưu hoặc chờ lượt đang xử lý hoàn tất.",
      );
    }
    return tx.horoscope_readings.create({
      data: {
        user_id: userId,
        period_type: "YEARLY",
        target_date: target,
        content: "{}",
        model: env.GEMINI_API_KEY ? env.GEMINI_MODEL : env.GROQ_MODEL,
        prompt_version: "yearly-reflection-pending",
        status: "PENDING",
      },
    });
  });

  const markFailed = async () => {
    await prisma.horoscope_readings
      .updateMany({
        where: { id: reservation.id, status: "PENDING" },
        data: { status: "FAILED", prompt_version: "yearly-reflection-failed" },
      })
      .catch(() => {});
  };

  const reserveAttempt =
    env.NODE_ENV === "production" || env.READING_AI_DAILY_ATTEMPTS > 0
      ? () =>
          env.READING_AI_DAILY_ATTEMPTS <= 0
            ? "DISABLED"
            : reserveProviderAttempt(prisma, env.READING_AI_DAILY_ATTEMPTS)
      : null;

  const prompt = `Viết lời chiêm nghiệm tiếng Việt theo năm ${input.year}, dành cho người sinh ngày ${input.birthDate}. Trả JSON {sections:[{title,body}]} gồm 4 phần về học tập/công việc, quan hệ, chăm sóc bản thân và việc thiện. Dùng ngôn ngữ gợi mở thực tế; không tự nhận đã tính lá số, không dự đoán vận hạn hay khẳng định tính cách từ ngày sinh, không chẩn đoán y tế, không tư vấn đầu tư, không hù dọa hoặc ép trả tiền. Mỗi phần tối đa 1000 ký tự.`;

  let result;
  try {
    result = await callYearlyAiProvider({
      prompt,
      reserveAttempt,
    });
  } catch (error) {
    await markFailed();
    throw error;
  }

  await prisma.$transaction(async (tx) => {
    // Dùng cùng khóa với bước dọn PENDING và giữ suất.
    await tx.$queryRaw`
      SELECT id FROM users
      WHERE id = ${userId}::uuid
      FOR UPDATE
    `;

    const updated = await tx.horoscope_readings.updateMany({
      where: {
        id: reservation.id,
        user_id: userId,
        status: "PENDING",
      },
      data: {
        content: JSON.stringify(result.reading),
        model: result.model,
        prompt_version: "yearly-reflection-v1",
        status: "SUCCEEDED",
      },
    });

    if (updated.count !== 1) {
      throw new ApiError(
        409,
        "Lượt diễn giải này đã kết thúc hoặc quá thời gian xử lý. Hãy kiểm tra các bản đã lưu trước khi tạo lượt khác.",
      );
    }
  });

  return {
    id: reservation.id,
    year: input.year,
    ...result.reading,
  };
}

async function listYearly(userId) {
  const rows = await prisma.horoscope_readings.findMany({
    where: { user_id: userId, status: "SUCCEEDED", prompt_version: "yearly-reflection-v1" },
    orderBy: { created_at: "desc" },
    take: 20,
  });
  const items = [];
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.content);
      items.push({ id: row.id, year: row.target_date.getUTCFullYear(), ...parsed });
    } catch {
      // Skip malformed stored payloads so valid history entries remain readable.
    }
  }
  return items;
}

async function getYearlyUsage(userId) {
  const now = new Date();
  if (!userId) {
    return {
      windowHours: 24,
      successfulLimit: 3,
      providerAttemptLimit: 5,
      successfulUsed: 0,
      inProgress: 0,
      successfulRemaining: 3,
      attemptsUsed: 0,
      attemptsRemaining: 5,
      nextUsableAt: null,
    };
  }
  const rows = await prisma.horoscope_readings.findMany({
    where: {
      user_id: userId,
      period_type: "YEARLY",
      created_at: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
    },
    select: { created_at: true, status: true },
    orderBy: { created_at: "asc" },
  });
  const occupied = rows.filter(
    (row) =>
      row.status === "SUCCEEDED" ||
      (row.status === "PENDING" && now.getTime() - row.created_at.getTime() <= 10 * 60 * 1000),
  );
  const attemptRecovery =
    rows.length >= 5 ? rows[rows.length - 5].created_at.getTime() + 24 * 60 * 60 * 1000 + 1 : null;
  const occupiedExpiries = occupied
    .map(
      (row) =>
        row.created_at.getTime() +
        (row.status === "PENDING" ? 10 * 60 * 1000 : 24 * 60 * 60 * 1000) +
        1,
    )
    .sort((a, b) => a - b);
  const occupiedRecovery =
    occupied.length >= 3 ? occupiedExpiries[occupied.length - 3] : null;
  const blockedUntil = [attemptRecovery, occupiedRecovery].filter((value) => value !== null);
  return {
    windowHours: 24,
    successfulLimit: 3,
    providerAttemptLimit: 5,
    successfulUsed: rows.filter((row) => row.status === "SUCCEEDED").length,
    inProgress: rows.filter(
      (row) => row.status === "PENDING" && now.getTime() - row.created_at.getTime() <= 10 * 60 * 1000,
    ).length,
    successfulRemaining: Math.max(0, 3 - occupied.length),
    attemptsUsed: rows.length,
    attemptsRemaining: Math.max(0, 5 - rows.length),
    nextUsableAt: blockedUntil.length ? new Date(Math.max(...blockedUntil)).toISOString() : null,
  };
}

module.exports = {
  generateYearly,
  listYearly,
  parseYearlyReading,
  parseGroqYearlyReading,
  callYearlyAiProvider,
  getYearlyUsage,
};

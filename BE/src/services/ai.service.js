const env = require("../config/env");
const logger = require("../utils/logger");
const { reserveProviderAttempt } = require("./reading-budget");

const FORBIDDEN_CLAIMS = /tai nạn đẫm máu|chết chóc|vong bám|tam tai tán gia|giải hạn tiền triệu|chắc chắn sẽ|chẩn đoán|bệnh lý/i;
const MOOD_AI_USER_DAILY_LIMIT = 10;
const MOOD_AI_MAX_TRACKED_USERS = 10_000;
const moodAiUsageByUser = new Map();

function vietnamDayKey(date = new Date()) {
  return new Date(date.getTime() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function consumeMoodAiUserQuota(userId, now = new Date()) {
  if (!userId) return true;
  const day = vietnamDayKey(now);
  const key = `${userId}:${day}`;
  if (moodAiUsageByUser.size >= MOOD_AI_MAX_TRACKED_USERS && !moodAiUsageByUser.has(key)) {
    for (const entryKey of moodAiUsageByUser.keys()) {
      if (!entryKey.endsWith(`:${day}`)) moodAiUsageByUser.delete(entryKey);
    }
    if (moodAiUsageByUser.size >= MOOD_AI_MAX_TRACKED_USERS) {
      const oldestKey = moodAiUsageByUser.keys().next().value;
      if (oldestKey !== undefined) moodAiUsageByUser.delete(oldestKey);
    }
  }
  const count = moodAiUsageByUser.get(key) || 0;
  if (count >= MOOD_AI_USER_DAILY_LIMIT) return false;
  moodAiUsageByUser.set(key, count + 1);
  return true;
}

function parseGeneratedText(payload) {
  const text = payload?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || "")
    .join("")
    .trim();
  if (!text) return null;

  try {
    const value = JSON.parse(text);
    if (
      typeof value.reflection !== "string" ||
      typeof value.actionTitle !== "string" ||
      typeof value.actionDescription !== "string"
    ) return null;

    const fields = [value.reflection, value.actionTitle, value.actionDescription];
    if (fields.some((field) => !field.trim() || field.length > 700 || FORBIDDEN_CLAIMS.test(field))) return null;
    return {
      reflection: value.reflection.trim(),
      actionTitle: value.actionTitle.trim(),
      actionDescription: value.actionDescription.trim(),
    };
  } catch {
    return null;
  }
}

async function enrichSignal(signal, { mood, contextKey, userId }) {
  if (
    !env.GEMINI_API_KEY ||
    contextKey === "general" ||
    (env.NODE_ENV === "production" && (!env.READING_AI_ENABLED || !env.READING_AI_DAILY_ATTEMPTS))
  ) {
    return { signal, aiUsed: false };
  }

  if (userId && !consumeMoodAiUserQuota(userId)) {
    return { signal, aiUsed: false };
  }

  if (env.NODE_ENV === "production" && env.READING_AI_DAILY_ATTEMPTS > 0) {
    try {
      const granted = await reserveProviderAttempt(
        require("../config/prisma"),
        env.READING_AI_DAILY_ATTEMPTS,
      );
      if (granted !== true) return { signal, aiUsed: false };
    } catch {
      return { signal, aiUsed: false };
    }
  }

  const contextLabel = {
    study: "học tập",
    work: "công việc",
    family: "gia đình",
    relationship: "tình cảm",
  }[contextKey];
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 2500);

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.GEMINI_MODEL)}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": env.GEMINI_API_KEY,
        },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{
            parts: [{
              text: `Viết lời gợi mở tinh thần bằng tiếng Việt cho người chọn cảm xúc "${mood}" và chủ đề "${contextLabel}". Chỉ dựa vào hai lựa chọn này; không đưa ra lời tiên đoán, chẩn đoán sức khỏe, phán xét, ép buộc hay yêu cầu chi tiền. Không giả làm ca dao hoặc trích dẫn dân gian. Trả đúng JSON với ba chuỗi reflection, actionTitle, actionDescription. reflection tối đa 450 ký tự; actionTitle tối đa 80; actionDescription tối đa 240.`,
            }],
          }],
          generationConfig: { responseMimeType: "application/json", temperature: 0.5, maxOutputTokens: 400 },
        }),
      },
    );
    if (!response.ok) return { signal, aiUsed: false };
    const generated = parseGeneratedText(await response.json());
    if (!generated) return { signal, aiUsed: false };

    return {
      aiUsed: true,
      signal: {
        ...signal,
        aiExplanation: {
          provider: "gemini",
          reflection: generated.reflection,
          action: {
            title: generated.actionTitle,
            description: generated.actionDescription,
          },
        },
      },
    };
  } catch (error) {
    logger.warn("Gemini mood enrichment unavailable; using curated signal", {
      reason: error.name === "AbortError" ? "timeout" : "provider_error",
    });
    return { signal, aiUsed: false };
  } finally {
    clearTimeout(timeout);
  }
}

module.exports = { enrichSignal, parseGeneratedText, FORBIDDEN_CLAIMS };

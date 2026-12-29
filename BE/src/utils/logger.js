const env = require("../config/env");

const priorities = { debug: 10, info: 20, warn: 30, error: 40 };
const SENSITIVE_KEY_PATTERN =
  /pass(word)?|secret|token|cookie|authorization|api[_-]?key|otp|code_hash|private[_-]?data[_-]?key|smtp_pass/i;
const SENSITIVE_QUERY_PARAM_PATTERN =
  /([?&](?:token|code|secret|vnp_SecureHash|password)=)[^&]*/gi;
const MAX_REDACT_DEPTH = 6;

function redactUrlString(value) {
  if (typeof value !== "string" || !value.includes("?")) return value;
  return value.replace(SENSITIVE_QUERY_PARAM_PATTERN, "$1[REDACTED]");
}

function redactSensitive(value, depth = 0, seen = new WeakSet()) {
  if (value === null || value === undefined) return value;
  if (typeof value !== "object") return value;
  if (depth >= MAX_REDACT_DEPTH) return "[MAX_DEPTH]";
  if (seen.has(value)) return "[CIRCULAR]";
  seen.add(value);

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
    };
  }

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, depth + 1, seen));
  }

  const output = {};
  for (const [key, entry] of Object.entries(value)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      output[key] = "[REDACTED]";
    } else if ((key === "path" || key === "url") && typeof entry === "string") {
      output[key] = redactUrlString(entry);
    } else {
      output[key] = redactSensitive(entry, depth + 1, seen);
    }
  }
  return output;
}

function log(level, message, context = {}) {
  if (priorities[level] < priorities[env.LOG_LEVEL]) return;
  const safeContext = redactSensitive(context);
  const contextFields = safeContext && typeof safeContext === "object" ? safeContext : {};
  const { message: contextMessage, ...restContext } = contextFields;
  const entry = JSON.stringify(
    {
      ...restContext,
      ...(contextMessage !== undefined ? { errorMessage: contextMessage } : {}),
      level,
      timestamp: new Date().toISOString(),
      message,
    },
    (_key, val) => (typeof val === "bigint" ? val.toString() : val),
  );
  if (level === "error") console.error(entry);
  else if (level === "warn") console.warn(entry);
  else console.log(entry);
}

module.exports = {
  debug: (message, context) => log("debug", message, context),
  info: (message, context) => log("info", message, context),
  warn: (message, context) => log("warn", message, context),
  error: (message, context) => log("error", message, context),
  redactSensitive,
};

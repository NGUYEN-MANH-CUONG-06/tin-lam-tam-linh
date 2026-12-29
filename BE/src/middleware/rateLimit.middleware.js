const { AUTH_RATE_LIMIT_MAX, AUTH_RATE_LIMIT_WINDOW_MS } = require("../config/constants");

const MAX_BUCKETS = 10_000;
const CLEANUP_THRESHOLD = 1_000;
const buckets = new Map();
let lastCleanupAt = 0;

function cleanupExpiredBuckets(now) {
  for (const [key, entry] of buckets) {
    if (entry.resetAt <= now) {
      buckets.delete(key);
    }
  }
  lastCleanupAt = now;
}

function authRateLimit(req, res, next) {
  const now = Date.now();
  if (
    now - lastCleanupAt >= 60_000 &&
    (now - lastCleanupAt >= AUTH_RATE_LIMIT_WINDOW_MS || buckets.size >= CLEANUP_THRESHOLD)
  ) {
    cleanupExpiredBuckets(now);
  }
  const key = req.ip || req.socket.remoteAddress || "unknown";
  const current = buckets.get(key);

  if (!current || current.resetAt <= now) {
    if (!current && buckets.size >= MAX_BUCKETS) {
      const oldestKey = buckets.keys().next().value;
      if (oldestKey !== undefined) buckets.delete(oldestKey);
    }
    buckets.set(key, { count: 1, resetAt: now + AUTH_RATE_LIMIT_WINDOW_MS });
    return next();
  }

  current.count += 1;
  if (current.count > AUTH_RATE_LIMIT_MAX) {
    res.set("Retry-After", String(Math.ceil((current.resetAt - now) / 1000)));
    return res.status(429).json({ success: false, message: "Too many authentication attempts", errors: [] });
  }
  return next();
}

module.exports = { authRateLimit };

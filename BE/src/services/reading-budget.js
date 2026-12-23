// One shared daily counter. The reserved window is outside the IP cleanup range.
// The server owns the limit. Zero keeps outbound calls disabled.
async function reserveProviderAttempt(db, limit) {
  if (!Number.isSafeInteger(limit) || limit < 0 || limit > 2147483647) {
    throw new TypeError("Invalid daily AI attempt limit");
  }
  if (!limit) return false;
  const rows = await db.$queryRaw`
    INSERT INTO public.api_rate_limit_buckets AS b
      (bucket_key, window_id, request_count, updated_at)
    VALUES ('reading:provider:global', 9223372036854775807, 1, clock_timestamp())
    ON CONFLICT (bucket_key, window_id) DO UPDATE SET
      request_count = CASE WHEN
        (b.updated_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <
        (excluded.updated_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
        THEN 1 ELSE b.request_count + 1 END,
      updated_at = greatest(b.updated_at, excluded.updated_at)
    WHERE b.request_count >= 0 AND (
      (b.updated_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <
      (excluded.updated_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
      OR b.request_count < ${limit})
    RETURNING request_count
  `;
  if (!Array.isArray(rows)) throw new Error("Invalid attempt counter response");
  if (!rows.length) return false;
  const count = rows[0]?.request_count;
  if (rows.length !== 1 || !Number.isInteger(count) || count < 1 || count > limit)
    throw new Error("Invalid attempt counter value");
  return true;
}
module.exports = { reserveProviderAttempt };

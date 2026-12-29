const { z } = require("zod");

const integer = (min, max) => z.union([z.number(), z.string().regex(/^[0-9]+$/)])
  .pipe(z.coerce.number().int().min(min).max(max));
const noteParams = z.object({ id: z.string().uuid() });

const calendarNoteSchema = z.object({
  title: z.string().trim().min(1).max(255),
  day: integer(1, 31),
  month: integer(1, 12),
  year: integer(1900, 9999),
  note: z.string().trim().max(2000).optional(),
}).refine(({ year, month, day }) => {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}, { path: ["day"], message: "Ngày không hợp lệ trong tháng đã chọn." });

module.exports = { calendarNoteSchema, noteParams };

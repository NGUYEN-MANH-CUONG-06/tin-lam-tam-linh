export type Period = "week" | "month";

export function startOfPeriod(anchor: string, period: Period) {
  const date = new Date(anchor + "T00:00:00Z");
  if (period === "month") date.setUTCDate(1);
  else date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  return date.toISOString().slice(0, 10);
}

export function shiftPeriod(anchor: string, period: Period, delta: -1 | 1, today: string) {
  const date = new Date(startOfPeriod(anchor, period) + "T00:00:00Z");
  if (period === "month") date.setUTCMonth(date.getUTCMonth() + delta);
  else date.setUTCDate(date.getUTCDate() + delta * 7);
  const next = date.toISOString().slice(0, 10);
  return next >= startOfPeriod(today, period) ? today : next;
}

export function rangeLabel(anchor: string, period: Period) {
  const start = startOfPeriod(anchor, period);
  const end = new Date(start + "T00:00:00Z");
  if (period === "month") end.setUTCMonth(end.getUTCMonth() + 1, 0);
  else end.setUTCDate(end.getUTCDate() + 6);
  const format = (s: string) => s.split("-").reverse().join("/");
  return format(start) + " – " + format(end.toISOString().slice(0, 10));
}

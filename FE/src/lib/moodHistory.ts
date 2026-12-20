import { startOfPeriod, type Period } from "./moodPeriod";

export function historyAnchor(past: string | null, today: string, period: Period) {
  return past && startOfPeriod(past, period) < startOfPeriod(today, period) ? past : null;
}

export function historyWindow(page: number, pageSize: number, total: number) {
  if (![page,pageSize,total].every(Number.isSafeInteger) || page < 1 || pageSize < 1 || total < 0)
    throw new Error("Invalid history pagination");
  const last = Math.max(1, Math.ceil(total / pageSize));
  const target = Math.min(page,last);
  return { target, first: total ? (target-1)*pageSize+1 : 0, end: Math.min(total,target*pageSize) };
}

export function historyCounts(summary: {
  total:number; byMood:{mood:string;count:number}[]; byDay:{day:string;count:number}[]
}, filter:string, total:number) {
  const sum = (rows:{count:number}[]) => rows.reduce((n,row) =>
    Number.isSafeInteger(row.count) && row.count >= 0 ? n + row.count : NaN,0);
  const filtered = filter ? sum(summary.byMood.filter(row=>row.mood===filter)) : summary.total;
  if (sum(summary.byMood)!==summary.total || sum(summary.byDay)!==summary.total || filtered!==total)
    throw new Error("Inconsistent mood history");
  return new Set(summary.byDay.filter(row=>row.count>0).map(row=>row.day)).size;
}

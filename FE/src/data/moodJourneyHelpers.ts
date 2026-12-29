import type { SavedSignalItem } from "../screens/AccountScreen";

export function normalizeJourneySearch(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/\s+/g, " ")
    .trim();
}

export interface JourneySummary {
  total: number;
  withJournal: number;
  starredCount: number;
  topMood: string | null;
}

export function computeJourneySummary(
  signals: SavedSignalItem[],
): JourneySummary {
  const counts = new Map<string, number>();
  let withJournal = 0;
  let starredCount = 0;

  for (const item of signals) {
    if (item.journal?.trim()) withJournal += 1;
    if (item.starred) starredCount += 1;
    if (item.mood) {
      counts.set(item.mood, (counts.get(item.mood) ?? 0) + 1);
    }
  }

  let topMood: string | null = null;
  let topCount = 0;
  for (const [mood, count] of counts.entries()) {
    if (count > topCount) {
      topMood = mood;
      topCount = count;
    }
  }

  return {
    total: signals.length,
    withJournal,
    starredCount,
    topMood,
  };
}

export interface JourneyFilterOptions {
  mood?: string;
  onlyStarred?: boolean;
  query?: string;
}

export function filterJourneySignals(
  signals: SavedSignalItem[],
  options: JourneyFilterOptions,
): SavedSignalItem[] {
  const normalizedQuery = normalizeJourneySearch(options.query ?? "");
  const moodFilter = options.mood?.trim() ?? "";

  return signals.filter((item) => {
    if (moodFilter && item.mood !== moodFilter) return false;
    if (options.onlyStarred && !item.starred) return false;
    if (!normalizedQuery) return true;

    const haystack = normalizeJourneySearch(
      [
        item.mood,
        item.poemLine1,
        item.poemLine2,
        item.journal ?? "",
        item.actionTitle ?? "",
        item.date,
      ].join(" "),
    );
    return haystack.includes(normalizedQuery);
  });
}

export interface MoodBreakdownItem {
  mood: string;
  count: number;
  percent: number;
}

export function buildMoodBreakdown(
  byMood: { mood: string; count: number }[],
  total: number,
): MoodBreakdownItem[] {
  const safeTotal = Math.max(1, total);
  return byMood
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count || a.mood.localeCompare(b.mood, "vi"))
    .map((entry) => ({
      mood: entry.mood,
      count: entry.count,
      percent: Math.max(
        1,
        Math.min(100, Math.round((entry.count / safeTotal) * 100)),
      ),
    }));
}

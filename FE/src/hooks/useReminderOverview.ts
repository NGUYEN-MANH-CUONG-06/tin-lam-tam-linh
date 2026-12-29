import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { apiRequest, getSessionGeneration, isSessionCurrent } from "../lib/api";
import {
  CALENDAR_NOTES_CHANGED_EVENT,
  parseCalendarPersonalNotes,
  readCalendarNotesRaw,
} from "../data/calendarData";
import {
  getStorageKey,
  getUpcomingReminders,
  loadSettings,
  type ReminderSettings,
  type UpcomingReminder,
} from "../data/reminderData";
import {
  buildMemorialUpcomingReminders,
  mergeHomeReminders,
} from "../data/todayHomeData";
import { maximum, type Anniversary } from "../lib/memorialForm";
import { useLocalDay } from "./useLocalDay";

export const REMINDERS_CHANGED_EVENT = CALENDAR_NOTES_CHANGED_EVENT;

type LunarRemote = {
  account: string;
  firstDay: boolean | null;
  fullMoon: boolean | null;
};

function isValidMemorialRow(x: Anniversary): boolean {
  return (
    !!x &&
    typeof x.id === "string" &&
    !!x.id.trim() &&
    [x.fullName, x.relationship, x.note, x.time].every((v) => typeof v === "string") &&
    (x.calendar === "LUNAR" || x.calendar === "SOLAR") &&
    Number.isInteger(x.month) &&
    x.month >= 1 &&
    x.month <= 12 &&
    Number.isInteger(x.day) &&
    x.day >= 1 &&
    x.day <= maximum(x) &&
    Array.isArray(x.offsets) &&
    x.offsets.every(Number.isInteger) &&
    (!x.upcoming || typeof x.upcoming.date === "string")
  );
}

function subscribe(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener(REMINDERS_CHANGED_EVENT, listener);

  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(REMINDERS_CHANGED_EVENT, listener);
  };
}

function readSnapshot(email?: string): string {
  let reminders = "";

  try {
    reminders = localStorage.getItem(getStorageKey(email)) || "";
  } catch {
    // Browser storage can be unavailable.
  }

  return JSON.stringify([reminders, readCalendarNotesRaw(email)]);
}

export function useReminderOverview(
  email?: string,
  accountId?: string,
  maxDays = 60,
): { upcoming: UpcomingReminder[] } {
  const today = useLocalDay(true);
  const [memorialRows, setMemorialRows] = useState<Anniversary[]>([]);
  const snapshot = useSyncExternalStore(
    subscribe,
    () => readSnapshot(email),
    () => '["","[]"]',
  );

  // Đồng bộ cả tùy chọn nhắc Mùng 1/Rằm và Lịch Giỗ gia tiên từ BE khi đăng nhập
  useEffect(() => {
    setMemorialRows([]);
    if (!accountId || !email) return;

    let active = true;
    const generation = getSessionGeneration();
    const controller = new AbortController();
    const valid = () => active && isSessionCurrent(generation);

    const syncRemote = () => {
      void apiRequest<LunarRemote>("/lunar-options", {
        method: "GET",
        signal: controller.signal,
      })
        .then((data) => {
          if (!valid()) return;
          if (
            data.account !== accountId ||
            ![data.firstDay, data.fullMoon].every((v) => v === null || typeof v === "boolean")
          ) {
            return;
          }
          const next: ReminderSettings = loadSettings(email);
          let previous: unknown;
          try {
            previous = JSON.parse(localStorage.getItem(getStorageKey(email)) || "{}")?.synced;
          } catch {
            previous = [];
          }
          const synced: Array<keyof ReminderSettings> = [];
          for (const key of ["firstDay", "fullMoon"] as const) {
            const value = data[key];
            if (value !== null) {
              next[key] = value;
              synced.push(key);
            } else if (Array.isArray(previous) && previous.includes(key)) {
              next[key] = false;
            }
          }
          try {
            localStorage.setItem(getStorageKey(email), JSON.stringify({ ...next, synced }));
            window.dispatchEvent(new Event(REMINDERS_CHANGED_EVENT));
          } catch {
            // Browser storage may be blocked.
          }
        })
        .catch(() => {
          // Keep existing local cache if offline.
        });

      void apiRequest<Anniversary[]>("/memorial-anniversaries", {
        method: "GET",
        signal: controller.signal,
      })
        .then((rows) => {
          if (!valid() || !Array.isArray(rows) || !rows.every(isValidMemorialRow)) return;
          setMemorialRows(rows);
        })
        .catch(() => {
          // Silent fail: memorials remain optional on the Home overview.
        });
    };

    syncRemote();
    const onFocus = () => {
      if (valid()) syncRemote();
    };
    window.addEventListener("focus", onFocus);

    return () => {
      active = false;
      controller.abort();
      window.removeEventListener("focus", onFocus);
    };
  }, [accountId, email]);

  const upcoming = useMemo(() => {
    const [, notesRaw] = JSON.parse(snapshot) as [string, string];
    const settings = loadSettings(email);
    const localItems = getUpcomingReminders(settings, parseCalendarPersonalNotes(notesRaw));
    const memorialItems = accountId ? buildMemorialUpcomingReminders(memorialRows, Date.now(), maxDays) : [];
    return mergeHomeReminders(localItems, memorialItems, maxDays);
  }, [accountId, email, maxDays, memorialRows, snapshot, today]);

  return { upcoming };
}

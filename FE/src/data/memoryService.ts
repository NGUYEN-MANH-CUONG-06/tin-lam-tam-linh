import { apiRequest } from "../lib/api";
import type { CalendarEventItem } from "./calendarData";

export function loadCalendarNotes(): Promise<CalendarEventItem[]> {
  return apiRequest<{ items: CalendarEventItem[] }>("/memory/calendar/notes").then((result) => result.items);
}

export function saveCalendarNote(input: Pick<CalendarEventItem, "title" | "day" | "month" | "year"> & { note?: string }) {
  return apiRequest<CalendarEventItem>("/memory/calendar/notes", { method: "POST", body: JSON.stringify(input) });
}

export function deleteCalendarNote(id: string) {
  return apiRequest(`/memory/calendar/notes/${encodeURIComponent(id)}`, { method: "DELETE" });
}

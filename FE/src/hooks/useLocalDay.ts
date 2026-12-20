import { useEffect, useState } from "react";

export function useLocalDay(vietnam = false): string {
  const readDay = () => vietnam
    ? new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10)
    : new Date().toDateString();
  const [day, setDay] = useState(readDay);

  useEffect(() => {
    let timer: number | ReturnType<typeof setTimeout> | undefined;

    const syncDay = () => {
      setDay(readDay());
    };

    const scheduleNextMidnight = () => {
      if (timer !== undefined) {
        window.clearTimeout(timer);
      }

      const now = new Date();
      const nextMidnight = new Date(now);

      if (vietnam) {
        nextMidnight.setTime(now.getTime() + 7 * 3600000);
        nextMidnight.setUTCHours(17, 0, 0, 0);
      } else nextMidnight.setHours(24, 0, 0, 0);

      timer = window.setTimeout(() => {
        syncDay();
        scheduleNextMidnight();
      }, nextMidnight.getTime() - now.getTime() + 100);
    };

    const refresh = () => {
      syncDay();
      scheduleNextMidnight();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refresh();
      }
    };

    refresh();

    window.addEventListener("focus", refresh);
    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    return () => {
      if (timer !== undefined) {
        window.clearTimeout(timer);
      }

      window.removeEventListener("focus", refresh);
      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );
    };
  }, [vietnam]);

  return day;
}

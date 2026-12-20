export function createMoodTurn() {
  let running: AbortController | undefined;
  let retry: { fingerprint: string; key: string } | undefined;
  return {
    busy: () => !!running,
    reset() {
      const old = running;
      running = retry = undefined;
      old?.abort();
    },
    async run<T>(
      fingerprint: string, timeout: number, current: () => boolean,
      load: (key: string, signal: AbortSignal) => Promise<T>,
      commit: (value: T, key: string) => void,
      fail: (error: unknown) => void,
    ) {
      if (running || !current()) return;
      if (retry?.fingerprint !== fingerprint)
        retry = { fingerprint, key: crypto.randomUUID() };
      const { key } = retry;
      const controller = new AbortController();
      running = controller;
      const timer = setTimeout(() => controller.abort(), timeout);
      try {
        const cancelled = new Promise<never>((_, reject) => {
          controller.signal.addEventListener("abort", () => reject(controller.signal.reason), { once: true });
        });
        const value = await Promise.race([load(key, controller.signal), cancelled]);
        if (running !== controller || !current()) return;
        retry = undefined;
        commit(value, key);
      } catch (error) {
        if (running === controller && current()) fail(error);
      } finally {
        clearTimeout(timer);
        if (running === controller) running = undefined;
      }
    },
  };
}

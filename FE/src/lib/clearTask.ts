export type ClearResult = "done" | "failed" | "local";

export function createClearTask() {
  let busy = false;
  let localOnly = false;
  return {
    busy: () => busy,
    localOnly: () => localOnly,
    async run(action: (retryLocal: boolean) => Promise<ClearResult>): Promise<ClearResult> {
      if (busy) return "failed";
      busy = true;
      try {
        const result = await action(localOnly);
        if (result !== "failed") localOnly = result === "local";
        return result;
      } catch {
        return "failed";
      } finally {
        busy = false;
      }
    },
  };
}

export function createMoodSaveGuard() {
  let owner: symbol | undefined;
  return {
    busy: () => owner !== undefined,
    reset() { owner = undefined; },
    begin(current: () => boolean) {
      if (owner || !current()) return;
      const token = Symbol();
      owner = token;
      return {
        current: () => owner === token && current(),
        finish() { if (owner === token) owner = undefined; },
      };
    },
  };
}

export function saveIdentity(
  previous: { fingerprint: string; key: string } | null,
  fields: readonly unknown[], initial?: string | null,
) {
  const fingerprint = JSON.stringify(fields);
  if (previous?.fingerprint === fingerprint) return previous;
  return { fingerprint, key: (!previous && initial) || crypto.randomUUID() };
}

export function matchesMoodReceipt(
  entry: { id: string; signalId: string; journal?: string } | null | undefined,
  signalId: string, checkInId: string | null | undefined, note: string,
) {
  return Boolean(entry && typeof entry.id === "string" && entry.id.trim() &&
    (!checkInId || entry.id === checkInId) && entry.signalId === signalId &&
    typeof (entry.journal ?? "") === "string" &&
    (entry.journal ?? "").trim() === note.trim());
}

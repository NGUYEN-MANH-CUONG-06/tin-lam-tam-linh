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

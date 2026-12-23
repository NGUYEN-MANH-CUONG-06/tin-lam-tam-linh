type Draw = { id: string; drawId?: string | null };

export async function saveDrawOnce<T extends Draw>(
  locks: Set<string>, key: string, drawId: string,
  current: () => boolean, load: () => Promise<T>,
  commit: (item:T) => Promise<void>,
) {
  if (!drawId || locks.has(key) || !current()) return false;
  locks.add(key);
  try {
    const item = await load();
    const expected = drawId.replace(/^guest:/, "");
    if (!current() || !expected || item.id !== expected || item.drawId !== expected) return false;
    await commit(item);
    return current();
  } catch {
    return false;
  } finally {
    locks.delete(key);
  }
}

export function mergeSavedDraw<T extends Draw>(rows:T[], item:T) {
  return rows.some(row => row.id === item.id || (item.drawId && row.drawId === item.drawId))
    ? rows : [item, ...rows];
}

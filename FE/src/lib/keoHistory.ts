export function orderedKeo<T extends { id: string; throwNumber: number }>(items: readonly T[]): T[] {
  const sorted = [...items].sort((a,b) => a.throwNumber - b.throwNumber);
  if (sorted.length > 3 || new Set(sorted.map(x => x.id)).size !== sorted.length ||
      sorted.some((x,i) => !x.id || x.throwNumber !== i + 1)) {
    throw new Error("Phiên gieo không đồng nhất. Hãy tải lại phiên.");
  }
  return sorted;
}

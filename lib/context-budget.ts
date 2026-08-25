export const MAX_CONTEXT_CHARS = 18_000;

export function applyContextBudget<T extends { text: string }>(
  sources: T[],
  maxChars: number = MAX_CONTEXT_CHARS
): T[] {
  const selected: T[] = [];
  let total = 0;

  for (const source of sources) {
    const cost = source.text.length;

    if (selected.length > 0 && total + cost > maxChars) {
      break;
    }

    selected.push(source);
    total += cost;

    if (total >= maxChars) {
      break;
    }
  }

  return selected;
}

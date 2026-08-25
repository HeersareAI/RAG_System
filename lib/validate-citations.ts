export type CitationValidationResult = {
  valid: boolean;
  invalidCitations: number[];
};

export function validateCitations(
  answer: string,
  sourceCount: number
): CitationValidationResult {
  const matches = answer.match(/\[(\d+)\]/g) ?? [];
  const invalid: number[] = [];

  for (const match of matches) {
    const value = Number(match.slice(1, -1));

    if (
      !Number.isInteger(value) ||
      value < 1 ||
      value > sourceCount
    ) {
      invalid.push(value);
    }
  }

  return {
    valid: invalid.length === 0,
    invalidCitations: [...new Set(invalid)],
  };
}

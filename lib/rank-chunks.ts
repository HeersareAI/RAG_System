export type RankedChunk = {
  id: string;
  score: number;
  text: string;
  filename: string;
  documentId: string;
  chunkIndex: number | null;
};

export type RankingOptions = {
  /** Minimum cosine similarity score to keep a chunk. */
  minScore?: number;
  /** Maximum number of chunks to return. */
  maxChunks?: number;
  /** Query topK from Pinecone. */
  queryTopK?: number;
  /** Cap total context text length (characters). */
  maxContextLength?: number;
  /** When true, ensure results come from multiple documents when possible. */
  diversify?: boolean;
  /** Keywords extracted from the query used for overlap boosting and filtering. */
  keywords?: string[];
  /** Minimum chunk text length (characters) to be considered useful. */
  minChunkLength?: number;
  /** Minimum fraction of query keywords that must appear in a chunk. */
  minKeywordCoverage?: number;
};

const DEFAULT_OPTIONS: Required<RankingOptions> = {
  minScore: 0.3,
  maxChunks: 6,
  queryTopK: 12,
  maxContextLength: 18000,
  diversify: false,
  keywords: [],
  minChunkLength: 40,
  minKeywordCoverage: 0,
};

export const MAX_CONTEXT_CHARS = 18000;

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function wordSet(text: string): Set<string> {
  return new Set(
    normalizeText(text)
      .split(/\s+/)
      .filter((word) => word.length > 2)
  );
}

function jaccardSimilarity(a: string, b: string): number {
  const setA = wordSet(a);
  const setB = wordSet(b);

  if (setA.size === 0 || setB.size === 0) {
    return 0;
  }

  let intersection = 0;

  for (const word of setA) {
    if (setB.has(word)) {
      intersection += 1;
    }
  }

  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

function isNearDuplicate(a: string, b: string): boolean {
  const normalizedA = normalizeText(a);
  const normalizedB = normalizeText(b);

  if (!normalizedA || !normalizedB) {
    return false;
  }

  // Exact match after normalization.
  if (normalizedA === normalizedB) {
    return true;
  }

  const shorterLength = Math.min(normalizedA.length, normalizedB.length);
  const longerLength = Math.max(normalizedA.length, normalizedB.length);

  // Substring containment in either direction.
  if (longerLength > shorterLength * 2) {
    return (
      normalizedA.includes(normalizedB) || normalizedB.includes(normalizedA)
    );
  }

  // Significant overlap: one contains most of the other.
  const shorter = normalizedA.length < normalizedB.length ? normalizedA : normalizedB;
  const longer = normalizedA.length < normalizedB.length ? normalizedB : normalizedA;

  if (shorter.length < 40) {
    return longer.includes(shorter);
  }

  // Check if at least 80% of the shorter text appears contiguously in the longer text.
  let matched = 0;
  const windowSize = Math.floor(shorter.length * 0.8);

  for (let i = 0; i <= shorter.length - windowSize; i++) {
    const window = shorter.slice(i, i + windowSize);
    if (longer.includes(window)) {
      matched = windowSize;
      break;
    }
  }

  if (matched / shorter.length >= 0.8) {
    return true;
  }

  // Word-level Jaccard overlap as a final check for rephrased duplicates.
  return jaccardSimilarity(a, b) >= 0.85;
}

function deduplicateChunks(chunks: RankedChunk[]): RankedChunk[] {
  const result: RankedChunk[] = [];

  for (const chunk of chunks) {
    const isDuplicate = result.some((existing) =>
      isNearDuplicate(existing.text, chunk.text)
    );

    if (!isDuplicate) {
      result.push(chunk);
    }
  }

  return result;
}

function diversifyByDocument(
  chunks: RankedChunk[],
  targetCount: number
): RankedChunk[] {
  const byDocument = new Map<string, RankedChunk[]>();

  for (const chunk of chunks) {
    const list = byDocument.get(chunk.documentId) || [];
    list.push(chunk);
    byDocument.set(chunk.documentId, list);
  }

  const result: RankedChunk[] = [];
  const documentIds = Array.from(byDocument.keys());
  let round = 0;

  while (result.length < targetCount) {
    let addedThisRound = false;

    for (const documentId of documentIds) {
      const list = byDocument.get(documentId);
      if (list && list[round]) {
        result.push(list[round]);
        addedThisRound = true;

        if (result.length >= targetCount) {
          break;
        }
      }
    }

    if (!addedThisRound) {
      break;
    }

    round++;
  }

  return result;
}

function capContextLength(
  chunks: RankedChunk[],
  maxLength: number
): RankedChunk[] {
  let total = 0;
  const result: RankedChunk[] = [];

  for (const chunk of chunks) {
    const chunkLength = chunk.text.length;

    if (result.length > 0 && total + chunkLength > maxLength) {
      break;
    }

    result.push(chunk);
    total += chunkLength;
  }

  return result;
}

function isNoiseChunk(text: string): boolean {
  // Reject chunks that are mostly whitespace, single repeated characters,
  // or only punctuation / numbers with no real words.
  const letters = text.replace(/[^\p{L}]/gu, "");
  const digits = text.replace(/[^\d]/gu, "");
  const total = text.trim().length;

  if (total === 0) {
    return true;
  }

  const letterRatio = letters.length / total;
  const digitRatio = digits.length / total;

  // Too few letters means it is probably a header/footer/page number/table.
  if (letterRatio < 0.3 && digitRatio < 0.5) {
    return true;
  }

  // Detect repeated single-character lines.
  const uniqueChars = new Set(text.replace(/\s/g, ""));
  if (uniqueChars.size <= 2 && total > 10) {
    return true;
  }

  return false;
}

function hasMinKeywordCoverage(
  text: string,
  keywords: string[],
  minCoverage: number
): boolean {
  if (minCoverage <= 0 || keywords.length === 0) {
    return true;
  }

  const normalizedText = " " + text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ") + " ";
  let matches = 0;

  for (const keyword of keywords) {
    const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = new RegExp(`\\b${escaped}\\b`, "i");
    if (pattern.test(normalizedText)) {
      matches += 1;
    }
  }

  return matches / keywords.length >= minCoverage;
}

export function rankAndDeduplicateChunks(
  chunks: RankedChunk[],
  options: RankingOptions = {}
): RankedChunk[] {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  // 1. Score threshold and quality filter.
  let ranked = chunks
    .filter((chunk) => chunk.score >= opts.minScore)
    .filter((chunk) => chunk.text.trim().length >= opts.minChunkLength)
    .filter((chunk) => !isNoiseChunk(chunk.text))
    .filter((chunk) =>
      hasMinKeywordCoverage(chunk.text, opts.keywords, opts.minKeywordCoverage)
    )
    .sort((a, b) => b.score - a.score);

  // 2. Deduplicate near-identical chunks.
  ranked = deduplicateChunks(ranked);

  // 3. Diversify across documents if requested (knowledge-base mode).
  if (opts.diversify) {
    ranked = diversifyByDocument(ranked, opts.maxChunks);
  }

  // 4. Cap to maxChunks.
  ranked = ranked.slice(0, opts.maxChunks);

  // 5. Cap total context length.
  ranked = capContextLength(ranked, opts.maxContextLength);

  return ranked;
}

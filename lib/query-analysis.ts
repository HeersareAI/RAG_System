export type QueryAnalysis = {
  /** Number of meaningful words in the query. */
  wordCount: number;
  /** Estimated complexity score from 1 (simple) to 5 (complex). */
  complexity: number;
  /** Keywords extracted from the query, suitable for overlap checks. */
  keywords: string[];
  /** Recommended Pinecone topK to retrieve before ranking. */
  recommendedTopK: number;
  /** Whether the query likely asks for multiple facts or a comparison. */
  isMultiPart: boolean;
};

const QUESTION_WORDS = new Set([
  "what",
  "who",
  "when",
  "where",
  "why",
  "how",
  "which",
  "describe",
  "explain",
  "compare",
  "contrast",
  "summarize",
  "list",
  "give",
  "tell",
]);

const STOP_WORDS = new Set([
  "a",
  "an",
  "the",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "have",
  "has",
  "had",
  "do",
  "does",
  "did",
  "will",
  "would",
  "could",
  "should",
  "may",
  "might",
  "must",
  "shall",
  "can",
  "need",
  "dare",
  "ought",
  "used",
  "to",
  "of",
  "in",
  "for",
  "on",
  "with",
  "at",
  "by",
  "from",
  "as",
  "into",
  "through",
  "during",
  "before",
  "after",
  "above",
  "below",
  "between",
  "under",
  "and",
  "but",
  "or",
  "yet",
  "so",
  "if",
  "because",
  "although",
  "though",
  "while",
  "whereas",
  "however",
  "therefore",
  "thus",
  "hence",
  "moreover",
  "furthermore",
  "nevertheless",
  "nonetheless",
  "otherwise",
  "instead",
  "me",
  "you",
  "he",
  "she",
  "it",
  "we",
  "they",
  "them",
  "his",
  "her",
  "its",
  "our",
  "their",
  "this",
  "that",
  "these",
  "those",
  "i",
  "my",
  "mine",
  "your",
  "yours",
  "ours",
  "theirs",
  "what",
  "which",
  "who",
  "whom",
  "whose",
  "where",
  "when",
  "why",
  "how",
]);

function extractKeywords(query: string): string[] {
  return query
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word));
}

function estimateComplexity(query: string, keywords: string[]): number {
  const lower = query.toLowerCase();
  const wordCount = lower.split(/\s+/).filter(Boolean).length;
  const questionCount = (lower.match(/\?/g) || []).length;
  const connectorCount = [" and ", " or ", ",", ";", " compared to ", " versus ", " vs ", " difference between ", " similarities between "].reduce(
    (count, token) => count + (lower.split(token).length - 1),
    0
  );

  const hasCompare = /\b(compare|contrast|versus|vs|differences?|similarities?|relationship between)\b/i.test(lower);
  const hasSummarize = /\b(summarize|summary|overview|main points?|key ideas?)\b/i.test(lower);
  const hasList = /\b(list|enumerate|what are|name the)\b/i.test(lower);

  let complexity = 1;

  if (wordCount >= 15) complexity += 1;
  if (wordCount >= 25) complexity += 1;
  if (questionCount >= 2 || connectorCount >= 2) complexity += 1;
  if (hasCompare || hasSummarize) complexity += 1;
  if (hasList) complexity += 1;

  if (keywords.length >= 5) complexity += 1;
  if (keywords.length >= 8) complexity += 1;

  return Math.min(Math.max(complexity, 1), 5);
}

function recommendedTopKFor(complexity: number, isMultiPart: boolean): number {
  const base = 8 + complexity * 2;
  const multiPartBoost = isMultiPart ? 4 : 0;
  return Math.min(base + multiPartBoost, 32);
}

export function analyzeQuery(query: string): QueryAnalysis {
  const trimmed = query.trim();
  const keywords = extractKeywords(trimmed);
  const complexity = estimateComplexity(trimmed, keywords);

  const lower = trimmed.toLowerCase();
  const isMultiPart =
    (lower.match(/\?/g) || []).length >= 2 ||
    /\b(compare|contrast|versus|vs|and|or)\b/i.test(lower) &&
      (lower.match(/\b(and|or)\b/g) || []).length >= 2;

  return {
    wordCount: trimmed.split(/\s+/).filter(Boolean).length,
    complexity,
    keywords,
    recommendedTopK: recommendedTopKFor(complexity, isMultiPart),
    isMultiPart,
  };
}

export function keywordOverlapScore(text: string, keywords: string[]): number {
  if (keywords.length === 0) {
    return 0;
  }

  const normalizedText = " " + text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ") + " ";
  let matches = 0;

  for (const keyword of keywords) {
    const pattern = new RegExp(`\\b${keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    if (pattern.test(normalizedText)) {
      matches += 1;
    }
  }

  return matches / keywords.length;
}

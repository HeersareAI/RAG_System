import { openai } from "@/lib/openai";
import { pineconeIndex } from "@/lib/pinecone";
import {
  analyzeQuery,
  keywordOverlapScore,
} from "@/lib/query-analysis";
import {
  rankAndDeduplicateChunks,
  RankingOptions,
  RankedChunk,
  MAX_CONTEXT_CHARS,
} from "@/lib/rank-chunks";

export async function retrieveRelevantChunks(
  question: string,
  documentId?: string,
  rankingOptions?: RankingOptions
): Promise<RankedChunk[]> {
  const analysis = analyzeQuery(question);

  const dynamicTopK =
    rankingOptions?.queryTopK ?? analysis.recommendedTopK;

  const opts: Required<RankingOptions> = {
    minScore: rankingOptions?.minScore ?? 0.3,
    maxChunks: rankingOptions?.maxChunks ?? 6,
    queryTopK: dynamicTopK,
    maxContextLength: rankingOptions?.maxContextLength ?? MAX_CONTEXT_CHARS,
    diversify: rankingOptions?.diversify ?? false,
    keywords: rankingOptions?.keywords ?? analysis.keywords,
    minChunkLength: rankingOptions?.minChunkLength ?? 40,
    minKeywordCoverage: rankingOptions?.minKeywordCoverage ?? 0,
  };

  const embeddingResponse = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: question,
  });

  const questionEmbedding = embeddingResponse.data[0].embedding;

  const results = await pineconeIndex.query({
    vector: questionEmbedding,
    topK: opts.queryTopK,
    includeMetadata: true,

    ...(documentId
      ? {
          filter: {
            documentId: {
              $eq: documentId,
            },
          },
        }
      : {}),
  });

  const matches: RankedChunk[] = results.matches
    .filter((match) => typeof match.metadata?.text === "string")
    .map((match) => ({
      id: match.id,
      score: match.score ?? 0,

      text:
        typeof match.metadata?.text === "string"
          ? match.metadata.text
          : "",

      filename:
        typeof match.metadata?.filename === "string"
          ? match.metadata.filename
          : "Unknown document",

      documentId:
        typeof match.metadata?.documentId === "string"
          ? match.metadata.documentId
          : "",

      chunkIndex:
        typeof match.metadata?.chunkIndex === "number"
          ? match.metadata.chunkIndex
          : null,
    }));

  // Boost chunks that explicitly contain query keywords. This compensates for
  // cases where semantic similarity is high but lexical overlap is low.
  if (opts.keywords.length > 0) {
    for (const match of matches) {
      const overlap = keywordOverlapScore(match.text, opts.keywords);
      const boost = overlap * 0.15;
      match.score = Math.min(match.score + boost, 1);
    }
  }

  return rankAndDeduplicateChunks(matches, opts);
}

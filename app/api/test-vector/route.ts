import { openai } from "@/lib/openai";
import { pineconeIndex } from "@/lib/pinecone";
import { logger } from "@/lib/logger";
import { jsonError, jsonSuccess } from "@/lib/api-response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET() {
  try {
    const embeddingResponse = await openai.embeddings.create({
      model: "text-embedding-3-small",
      input: "This is a test document for our RAG system.",
    });

    const rawEmbedding = embeddingResponse.data?.[0]?.embedding;

    if (!rawEmbedding) {
      throw new Error("No embedding returned from OpenAI");
    }

    const embedding = Array.from(rawEmbedding as number[]);

    await pineconeIndex.upsert({
      records: [
        {
          id: "test-vector-1",
          values: embedding,
          metadata: {
            text: "This is a test document for our RAG system.",
            source: "test",
          },
        },
      ],
    });

    return jsonSuccess(
      {
        dimensions: embedding.length,
      },
      "OpenAI embedding created and stored in Pinecone"
    );
  } catch (error) {
    logger.error("Vector test error:", error);

    return jsonError(
      "OpenAI or Pinecone test failed",
      500,
      { error }
    );
  }
}

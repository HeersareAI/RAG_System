import { logger } from "@/lib/logger";
import {
  jsonError,
  jsonBadRequest,
  jsonSuccess,
} from "@/lib/api-response";
import { retrieveRelevantChunks } from "@/lib/retrieval";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const { question, documentId } = body;

    if (
      typeof question !== "string" ||
      !question.trim()
    ) {
      return jsonBadRequest("Question is required");
    }

    if (
      typeof documentId !== "string" ||
      !documentId.trim()
    ) {
      return jsonBadRequest("Document ID is required");
    }

    const chunks = await retrieveRelevantChunks(
      question.trim(),
      documentId.trim(),
      {
        minScore: 0.3,
        maxChunks: 5,
        queryTopK: 10,
        diversify: false,
      }
    );

    return jsonSuccess(
      {
        question,
        documentId,
        results: chunks,
      },
      "Relevant content retrieved"
    );
  } catch (error) {
    logger.error("Retrieval error:", error);

    return jsonError(
      "Failed to retrieve relevant content",
      500,
      { error }
    );
  }
}

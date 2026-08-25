import OpenAI from "openai";
import { getEnv } from "@/lib/env";
import { logger } from "@/lib/logger";
import { jsonError, jsonBadRequest, jsonSuccess } from "@/lib/api-response";
import { retrieveRelevantChunks } from "@/lib/retrieval";
import { validateCitations } from "@/lib/validate-citations";
import {
  applyContextBudget,
  MAX_CONTEXT_CHARS,
} from "@/lib/context-budget";

const openai = new OpenAI({
  apiKey: getEnv().OPENAI_API_KEY,
});

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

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
        maxChunks: 6,
        queryTopK: 10,
        maxContextLength: MAX_CONTEXT_CHARS,
        diversify: false,
      }
    );

    if (chunks.length === 0) {
      return jsonSuccess(
        {
          answer:
            "I couldn't find relevant information in this document.",
          sources: [],
        },
        "No relevant content found"
      );
    }

    const budgetedChunks = applyContextBudget(chunks, MAX_CONTEXT_CHARS);

    const numberedSources = budgetedChunks.map((chunk, index) => ({
      sourceNumber: index + 1,
      documentId: chunk.documentId,
      filename: chunk.filename,
      chunkIndex: chunk.chunkIndex,
      score: chunk.score,
      text: chunk.text,
    }));

    const context = numberedSources
      .map(
        (source) =>
          `[Source ${source.sourceNumber}]
Filename: ${source.filename}
Chunk: ${source.chunkIndex ?? "Unknown"}

${source.text}`
      )
      .join("\n\n");

    const sources = numberedSources.map((source) => ({
      number: source.sourceNumber,
      filename: source.filename,
      chunkIndex: source.chunkIndex,
      score: source.score,
      text: source.text,
    }));

    const stream = await openai.chat.completions.create({
      model: "gpt-4.1-mini",
      stream: true,
      messages: [
        {
          role: "system",
          content: `
You are a document question-answering assistant.

Answer the user's question using only the supplied sources.

Citation rules:
- Cite every factual claim with [N] inline, where N is the source number.
- Only cite a source if it directly supports the claim.
- If multiple sources support a claim, use [1][3].
- If the answer is not supported by the supplied sources, say so and do not invent citations.
- Be clear and concise.
`,
        },
        {
          role: "user",
          content: `
DOCUMENT CONTEXT:

${context}

USER QUESTION:

${question}
`,
        },
      ],
    });

    const encoder = new TextEncoder();
    const sourcesFrame = `__RAG_SOURCES__${encodeURIComponent(
      JSON.stringify(sources)
    )}__END_RAG_SOURCES__`;

    const readableStream = new ReadableStream({
      async start(controller) {
        controller.enqueue(encoder.encode(sourcesFrame));

        let fullAnswer = "";

        for await (const part of stream) {
          const delta = part.choices[0]?.delta?.content;

          if (delta) {
            fullAnswer += delta;
            controller.enqueue(encoder.encode(delta));
          }
        }

        const citationCheck = validateCitations(
          fullAnswer,
          numberedSources.length
        );

        if (!citationCheck.valid) {
          logger.warn(
            "Invalid RAG citations:",
            citationCheck.invalidCitations
          );
        }

        controller.close();
      },
    });

    return new Response(readableStream, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
      },
    });
  } catch (error) {
    logger.error("RAG chat error:", error);

    return jsonError(
      "Failed to answer question",
      500,
      { error }
    );
  }
}

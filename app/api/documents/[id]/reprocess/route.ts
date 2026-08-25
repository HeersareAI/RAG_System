import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { logger } from "@/lib/logger";
import {
  jsonError,
  jsonBadRequest,
  jsonNotFound,
  jsonSuccess,
} from "@/lib/api-response";
import { pineconeIndex } from "@/lib/pinecone";
import { DocumentModel } from "@/models/Document";
import { extractTextFromBuffer } from "@/lib/extract-text";
import { chunkText } from "@/lib/chunk-text";
import { createEmbeddings } from "@/lib/embeddings";
import { fetchOriginalFile } from "@/lib/file-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return jsonBadRequest("Invalid document ID");
    }

    await connectToDatabase();

    const document = await DocumentModel.findById(id);

    if (!document) {
      return jsonNotFound("Document not found");
    }

    if (!document.fileUrl) {
      return jsonBadRequest(
        "This document was uploaded before persistent file storage was enabled. Please upload it again."
      );
    }

    await DocumentModel.findByIdAndUpdate(id, {
      status: "processing",
      error: null,
    });

    // Fetch the stored original file and re-extract text.
    const buffer = await fetchOriginalFile(document.fileUrl, document.fileKey);
    const extracted = await extractTextFromBuffer(buffer, document.mimeType);

    if (!extracted.text.trim()) {
      await DocumentModel.findByIdAndUpdate(id, {
        status: "failed",
        chunkCount: 0,
        error: "No readable text found in this document",
      });

      return jsonBadRequest(
        "No readable text found in this document"
      );
    }

    const chunks = chunkText(extracted.text, document.mimeType);

    if (chunks.length === 0) {
      await DocumentModel.findByIdAndUpdate(id, {
        status: "failed",
        chunkCount: 0,
        error: "No text chunks could be created",
      });

      return jsonBadRequest(
        "No text chunks could be created"
      );
    }

    const embeddings = await createEmbeddings(
      chunks.map((chunk) => chunk.text)
    );

    if (embeddings.length !== chunks.length) {
      throw new Error(
        `Embedding count mismatch: ${embeddings.length} embeddings for ${chunks.length} chunks`
      );
    }

    const vectors = chunks.map((chunk, index) => ({
      id: `${id}-chunk-${chunk.chunkIndex}`,
      values: embeddings[index],
      metadata: {
        documentId: id,
        filename: document.name,
        mimeType: document.mimeType,
        chunkIndex: chunk.chunkIndex,
        text: chunk.text,
      },
    }));

    // Only delete the old vectors after the new extraction and embeddings
    // are successfully prepared. This keeps the document searchable if
    // reprocessing fails partway through.
    if (document.chunkCount > 0) {
      const oldVectorIds = Array.from(
        { length: document.chunkCount },
        (_, index) => `${id}-chunk-${index}`
      );

      await pineconeIndex.deleteMany({
        ids: oldVectorIds,
      });
    }

    await pineconeIndex.upsert({ records: vectors });

    await DocumentModel.findByIdAndUpdate(id, {
      status: "ready",
      chunkCount: chunks.length,
      error: null,
    });

    return jsonSuccess(
      {
        document: {
          id,
          name: document.name,
          mimeType: document.mimeType,
          size: document.size,
          status: "ready",
          chunkCount: chunks.length,
          fileUrl: document.fileUrl,
          fileKey: document.fileKey,
        },
        processing: {
          characters: extracted.text.length,
          pageCount: extracted.pageCount,
          chunks: chunks.length,
          embeddings: embeddings.length,
          vectorsStored: vectors.length,
        },
      },
      "Document reprocessed successfully"
    );
  } catch (error) {
    logger.error("Document reprocess error:", error);

    try {
      await connectToDatabase();
      const { id } = await params;
      await DocumentModel.findByIdAndUpdate(id, {
        status: "failed",
        error:
          error instanceof Error
            ? error.message
            : "Unknown reprocessing error",
      });
    } catch (updateError) {
      logger.error("Failed to update document status:", updateError);
    }

    return jsonError(
      "Failed to reprocess document",
      500,
      { error }
    );
  }
}

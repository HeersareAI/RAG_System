import { connectToDatabase } from "@/lib/mongodb";
import { logger } from "@/lib/logger";
import {
  jsonError,
  jsonBadRequest,
  jsonSuccess,
} from "@/lib/api-response";
import { DocumentModel } from "@/models/Document";
import { extractTextFromFile } from "@/lib/extract-text";
import { chunkText } from "@/lib/chunk-text";
import { createEmbeddings } from "@/lib/embeddings";
import { pineconeIndex } from "@/lib/pinecone";
import { storeOriginalFile } from "@/lib/file-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const MAX_FILE_SIZE = 10 * 1024 * 1024;

const ALLOWED_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "text/markdown",
];

export async function POST(request: Request) {
  let documentId: string | null = null;

  try {
    const formData = await request.formData();

    const file = formData.get("file");

    if (!(file instanceof File)) {
      return jsonBadRequest("No file provided");
    }

    // Check file size
    if (file.size > MAX_FILE_SIZE) {
      return jsonBadRequest(
        "File is too large. Maximum size is 10 MB."
      );
    }

    // Check file type
    if (!ALLOWED_TYPES.includes(file.type)) {
      return jsonBadRequest(
        "Unsupported file type. Use PDF, DOCX, TXT, or MD."
      );
    }

    await connectToDatabase();

    const document = await DocumentModel.create({
      name: file.name,
      originalName: file.name,
      mimeType: file.type,
      size: file.size,
      status: "processing",
      chunkCount: 0,
    });

    documentId = document._id.toString();

    // Persist the original file so it can be reprocessed or downloaded later.
    const { fileUrl, fileKey } = await storeOriginalFile(file, documentId!);

    await DocumentModel.findByIdAndUpdate(document._id, {
      fileUrl,
      fileKey,
    });

    const extracted = await extractTextFromFile(file);

    if (!extracted.text.trim()) {
      await DocumentModel.findByIdAndUpdate(document._id, {
        status: "failed",
        error: "No readable text found in this document",
      });

      return jsonBadRequest(
        "No readable text found in this document"
      );
    }

    const chunks = chunkText(extracted.text, file.type);

    if (chunks.length === 0) {
      await DocumentModel.findByIdAndUpdate(document._id, {
        status: "failed",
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
      id: `${documentId}-chunk-${chunk.chunkIndex}`,
      values: embeddings[index],
      metadata: {
        documentId: documentId!,
        filename: file.name,
        mimeType: file.type,
        chunkIndex: chunk.chunkIndex,
        text: chunk.text,
      },
    }));

    await pineconeIndex.upsert({ records: vectors });

    await DocumentModel.findByIdAndUpdate(document._id, {
      status: "ready",
      chunkCount: chunks.length,
      error: null,
    });

    return jsonSuccess(
      {
        document: {
          id: documentId,
          name: document.name,
          mimeType: document.mimeType,
          size: document.size,
          status: "ready",
          chunkCount: chunks.length,
          fileUrl,
          fileKey,
        },
        processing: {
          characters: extracted.text.length,
          pageCount: extracted.pageCount,
          chunks: chunks.length,
          embeddings: embeddings.length,
          vectorsStored: vectors.length,
        },
      },
      "Document processed successfully",
      201
    );
  } catch (error) {
    logger.error("Document processing error:", error);

    if (documentId) {
      try {
        await connectToDatabase();

        await DocumentModel.findByIdAndUpdate(documentId, {
          status: "failed",
          error:
            error instanceof Error
              ? error.message
              : "Unknown processing error",
        });
      } catch (updateError) {
        logger.error("Failed to update document status:", updateError);
      }
    }

    return jsonError(
      "Failed to process document",
      500,
      { error }
    );
  }
}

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
import { deleteOriginalFile } from "@/lib/file-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return jsonBadRequest("Invalid document ID");
    }

    await connectToDatabase();

    const document = await DocumentModel.findById(id).lean();

    if (!document) {
      return jsonNotFound("Document not found");
    }

    return jsonSuccess(
      {
        document: {
          id: document._id.toString(),
          name: document.name,
          originalName: document.originalName,
          mimeType: document.mimeType,
          size: document.size,
          status: document.status,
          chunkCount: document.chunkCount,
          fileUrl: document.fileUrl,
          fileKey: document.fileKey,
          createdAt: document.createdAt,
        },
      },
      "Document loaded"
    );
  } catch (error) {
    logger.error("Get document error:", error);

    return jsonError(
      "Failed to load document",
      500,
      { error }
    );
  }
}

export async function DELETE(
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

    const warnings: { step: string; error: string }[] = [];

    // Delete every Pinecone vector belonging to this document.
    if (document.chunkCount > 0) {
      const vectorIds = Array.from(
        { length: document.chunkCount },
        (_, index) => `${id}-chunk-${index}`
      );

      try {
        await pineconeIndex.deleteMany({
          ids: vectorIds,
        });
      } catch (vectorError) {
        const message =
          vectorError instanceof Error
            ? vectorError.message
            : "Unknown error";
        logger.error(
          `Failed to delete Pinecone vectors for document ${id}:`,
          vectorError
        );
        warnings.push({ step: "vectors", error: message });
      }
    }

    // Delete the stored original file.
    try {
      await deleteOriginalFile(document.fileUrl, document.fileKey);
    } catch (fileError) {
      const message =
        fileError instanceof Error
          ? fileError.message
          : "Unknown error";
      logger.error(
        `Failed to delete original file for document ${id}:`,
        fileError
      );
      warnings.push({ step: "file", error: message });
    }

    // Delete the MongoDB record.
    await DocumentModel.findByIdAndDelete(id);

    return jsonSuccess(
      {
        documentId: id,
        warnings,
      },
      "Document deleted successfully"
    );
  } catch (error) {
    logger.error("Delete document error:", error);

    return jsonError(
      "Failed to delete document",
      500,
      { error }
    );
  }
}

import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { logger } from "@/lib/logger";
import {
  jsonError,
  jsonBadRequest,
  jsonNotFound,
} from "@/lib/api-response";
import { DocumentModel } from "@/models/Document";
import { fetchOriginalFile } from "@/lib/file-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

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

    if (!document.fileUrl) {
      return jsonNotFound(
        "Original file is not available for this document. It may have been uploaded before persistent storage was enabled."
      );
    }

    const buffer = await fetchOriginalFile(
      document.fileUrl,
      document.fileKey
    );

    const arrayBuffer = new ArrayBuffer(buffer.byteLength);
    new Uint8Array(arrayBuffer).set(buffer);

    return new Response(arrayBuffer, {
      headers: {
        "Content-Type": document.mimeType,
        "Content-Disposition": `attachment; filename="${encodeURIComponent(
          document.originalName
        )}"`,
      },
    });
  } catch (error) {
    logger.error("Download original file error:", error);

    return jsonError(
      "Failed to download original file",
      500,
      { error }
    );
  }
}

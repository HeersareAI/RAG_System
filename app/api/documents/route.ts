import { connectToDatabase } from "@/lib/mongodb";
import { logger } from "@/lib/logger";
import { jsonError, jsonSuccess } from "@/lib/api-response";
import { DocumentModel } from "@/models/Document";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET() {
  try {
    await connectToDatabase();

    const documents = await DocumentModel.find()
      .sort({ createdAt: -1 })
      .lean();

    return jsonSuccess(
      {
        documents: documents.map((document) => ({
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
          updatedAt: document.updatedAt,
        })),
      },
      "Documents loaded"
    );
  } catch (error) {
    logger.error("Get documents error:", error);

    return jsonError(
      "Failed to load documents",
      500,
      { error }
    );
  }
}

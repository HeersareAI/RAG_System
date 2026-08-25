import { connectToDatabase } from "@/lib/mongodb";
import { logger } from "@/lib/logger";
import {
  jsonError,
  jsonBadRequest,
  jsonSuccess,
} from "@/lib/api-response";
import { ConversationModel } from "@/models/Conversation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET() {
  try {
    await connectToDatabase();

    const conversations = await ConversationModel.find()
      .sort({ updatedAt: -1 })
      .select(
        "title mode documentId documentName createdAt updatedAt"
      )
      .lean();

    return jsonSuccess(
      {
        conversations: conversations.map(
          (conversation) => ({
            id: conversation._id.toString(),
            title: conversation.title,
            mode: conversation.mode,
            documentId: conversation.documentId,
            documentName: conversation.documentName,
            createdAt: conversation.createdAt,
            updatedAt: conversation.updatedAt,
          })
        ),
      },
      "Conversations loaded"
    );
  } catch (error) {
    logger.error(
      "Get conversations error:",
      error
    );

    return jsonError(
      "Failed to load conversations",
      500,
      { error }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    const {
      mode,
      documentId,
      documentName,
      title: requestedTitle,
    } = body;

    if (
      mode !== "document" &&
      mode !== "knowledge-base"
    ) {
      return jsonBadRequest("Invalid conversation mode");
    }

    if (mode === "document" && !documentId) {
      return jsonBadRequest(
        "documentId is required for document chat"
      );
    }

    const title =
      requestedTitle ||
      (mode === "document"
        ? documentName || "Document Chat"
        : "Knowledge Base Chat");

    await connectToDatabase();

    const conversation =
      await ConversationModel.create({
        title,
        mode,
        documentId:
          mode === "document"
            ? documentId
            : null,
        documentName:
          mode === "document"
            ? documentName || null
            : null,
        messages: [],
      });

    return jsonSuccess(
      {
        conversation: {
          id: conversation._id.toString(),
          title: conversation.title,
          mode: conversation.mode,
          documentId: conversation.documentId,
          documentName:
            conversation.documentName,
          messages: conversation.messages,
          createdAt: conversation.createdAt,
          updatedAt: conversation.updatedAt,
        },
      },
      "Conversation created",
      201
    );
  } catch (error) {
    logger.error(
      "Create conversation error:",
      error
    );

    return jsonError(
      "Failed to create conversation",
      500,
      { error }
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const mode = searchParams.get("mode");
    const documentId = searchParams.get("documentId");

    if (mode !== "document" && mode !== "knowledge-base") {
      return jsonBadRequest("Invalid conversation mode");
    }

    await connectToDatabase();

    const filter: Record<string, unknown> = { mode };

    if (mode === "document" && documentId) {
      filter.documentId = documentId;
    }

    const result = await ConversationModel.deleteMany(filter);

    return jsonSuccess(
      {
        deletedCount: result.deletedCount,
      },
      "Conversations cleared successfully"
    );
  } catch (error) {
    logger.error("Clear conversations error:", error);

    return jsonError(
      "Failed to clear conversations",
      500,
      { error }
    );
  }
}

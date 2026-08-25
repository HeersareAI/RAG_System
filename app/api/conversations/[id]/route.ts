import mongoose from "mongoose";
import { connectToDatabase } from "@/lib/mongodb";
import { logger } from "@/lib/logger";
import {
  jsonError,
  jsonBadRequest,
  jsonNotFound,
  jsonSuccess,
} from "@/lib/api-response";
import { ConversationModel } from "@/models/Conversation";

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
      return jsonBadRequest("Invalid conversation ID");
    }

    await connectToDatabase();

    const conversation =
      await ConversationModel.findById(id).lean();

    if (!conversation) {
      return jsonNotFound("Conversation not found");
    }

    return jsonSuccess(
      {
        conversation: {
          id: conversation._id.toString(),
          title: conversation.title,
          mode: conversation.mode,
          documentId: conversation.documentId,
          documentName:
            conversation.documentName,

          messages: conversation.messages.map(
            (message: any) => ({
              id: message._id.toString(),
              role: message.role,
              content: message.content,
              sources: message.sources || [],
              createdAt: message.createdAt,
            })
          ),

          createdAt: conversation.createdAt,
          updatedAt: conversation.updatedAt,
        },
      },
      "Conversation loaded"
    );
  } catch (error) {
    logger.error(
      "Get conversation error:",
      error
    );

    return jsonError(
      "Failed to load conversation",
      500,
      { error }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return jsonBadRequest("Invalid conversation ID");
    }

    const body = await request.json();
    const { title } = body;

    if (!title || typeof title !== "string" || title.trim().length === 0) {
      return jsonBadRequest("Title is required");
    }

    await connectToDatabase();

    const conversation = await ConversationModel.findByIdAndUpdate(
      id,
      { title: title.trim() },
      { returnDocument: "after" }
    ).lean();

    if (!conversation) {
      return jsonNotFound("Conversation not found");
    }

    return jsonSuccess(
      {
        conversation: {
          id: conversation._id.toString(),
          title: conversation.title,
          mode: conversation.mode,
          documentId: conversation.documentId,
          documentName: conversation.documentName,
          createdAt: conversation.createdAt,
          updatedAt: conversation.updatedAt,
        },
      },
      "Conversation renamed successfully"
    );
  } catch (error) {
    logger.error("Rename conversation error:", error);

    return jsonError(
      "Failed to rename conversation",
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
      return jsonBadRequest("Invalid conversation ID");
    }

    await connectToDatabase();

    const conversation = await ConversationModel.findByIdAndDelete(id);

    if (!conversation) {
      return jsonNotFound("Conversation not found");
    }

    return jsonSuccess(
      {
        conversationId: id,
      },
      "Conversation deleted successfully"
    );
  } catch (error) {
    logger.error("Delete conversation error:", error);

    return jsonError(
      "Failed to delete conversation",
      500,
      { error }
    );
  }
}

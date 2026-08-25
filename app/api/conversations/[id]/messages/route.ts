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

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    const {
      role,
      content,
      sources = [],
    } = body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return jsonBadRequest("Invalid conversation ID");
    }

    if (
      role !== "user" &&
      role !== "assistant"
    ) {
      return jsonBadRequest("Invalid message role");
    }

    if (
      typeof content !== "string" ||
      !content.trim()
    ) {
      return jsonBadRequest("Message content is required");
    }

    await connectToDatabase();

    const conversation =
      await ConversationModel.findByIdAndUpdate(
        id,
        {
          $push: {
            messages: {
              role,
              content: content.trim(),
              sources:
                role === "assistant"
                  ? sources
                  : [],
              createdAt: new Date(),
            },
          },
        },
        {
          returnDocument: "after",
        }
      );

    if (!conversation) {
      return jsonNotFound("Conversation not found");
    }

    return jsonSuccess(
      {},
      "Message saved"
    );
  } catch (error) {
    logger.error(
      "Save message error:",
      error
    );

    return jsonError(
      "Failed to save message",
      500,
      { error }
    );
  }
}

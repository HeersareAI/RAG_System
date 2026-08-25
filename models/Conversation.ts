import mongoose, { Schema } from "mongoose";

const SourceSchema = new Schema(
  {
    documentId: {
      type: String,
      default: "",
    },
    filename: {
      type: String,
      required: true,
    },
    chunkIndex: {
      type: Number,
      default: null,
    },
    score: {
      type: Number,
      default: 0,
    },
    text: {
      type: String,
      default: "",
    },
  },
  {
    _id: false,
  }
);

const MessageSchema = new Schema(
  {
    role: {
      type: String,
      enum: ["user", "assistant"],
      required: true,
    },

    content: {
      type: String,
      required: true,
    },

    sources: {
      type: [SourceSchema],
      default: [],
    },

    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    _id: true,
  }
);

const ConversationSchema = new Schema(
  {
    title: {
      type: String,
      default: "New Chat",
      trim: true,
    },

    mode: {
      type: String,
      enum: ["document", "knowledge-base"],
      required: true,
    },

    documentId: {
      type: String,
      default: null,
    },

    documentName: {
      type: String,
      default: null,
    },

    messages: {
      type: [MessageSchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

export const ConversationModel =
  mongoose.models.Conversation ||
  mongoose.model("Conversation", ConversationSchema);

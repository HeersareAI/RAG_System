import mongoose, { Schema, Document as MongooseDocument } from "mongoose";

export interface IDocument extends MongooseDocument {
  name: string;
  originalName: string;
  mimeType: string;
  size: number;
  status: "processing" | "ready" | "failed";
  chunkCount: number;
  fileUrl?: string;
  fileKey?: string;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
}

const DocumentSchema = new Schema<IDocument>(
  {
    name: {
      type: String,
      required: true,
    },

    originalName: {
      type: String,
      required: true,
    },

    mimeType: {
      type: String,
      required: true,
    },

    size: {
      type: Number,
      required: true,
    },

    status: {
      type: String,
      enum: ["processing", "ready", "failed"],
      default: "processing",
    },

    chunkCount: {
      type: Number,
      default: 0,
    },

    fileUrl: {
      type: String,
      required: false,
    },

    fileKey: {
      type: String,
      required: false,
    },

    error: {
      type: String,
      required: false,
    },
  },
  {
    timestamps: true,
  }
);

export const DocumentModel =
  mongoose.models.Document ||
  mongoose.model<IDocument>("Document", DocumentSchema);

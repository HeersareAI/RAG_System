import { connectToDatabase } from "@/lib/mongodb";
import { logger } from "@/lib/logger";
import { jsonError, jsonSuccess } from "@/lib/api-response";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 10;

export async function GET() {
  try {
    await connectToDatabase();

    return jsonSuccess(
      {},
      "MongoDB connected successfully"
    );
  } catch (error) {
    logger.error("MongoDB connection test failed:", error);

    return jsonError(
      "MongoDB connection failed",
      500,
      { error }
    );
  }
}

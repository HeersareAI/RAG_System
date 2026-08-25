const requiredServerEnv = [
  "MONGODB_URI",
  "OPENAI_API_KEY",
  "PINECONE_API_KEY",
  "PINECONE_INDEX_NAME",
] as const;

type RequiredServerEnv = (typeof requiredServerEnv)[number];

function getRequiredEnv(name: RequiredServerEnv): string {
  const value = process.env[name];

  if (!value || !value.trim()) {
    throw new Error(
      `Missing required environment variable: ${name}`
    );
  }

  return value.trim();
}

export const env = {
  MONGODB_URI: getRequiredEnv("MONGODB_URI"),
  OPENAI_API_KEY: getRequiredEnv("OPENAI_API_KEY"),
  PINECONE_API_KEY: getRequiredEnv("PINECONE_API_KEY"),
  PINECONE_INDEX_NAME: getRequiredEnv(
    "PINECONE_INDEX_NAME"
  ),

  // Optional because the app supports local file-storage fallback.
  BLOB_READ_WRITE_TOKEN:
    process.env.BLOB_READ_WRITE_TOKEN?.trim() || null,

  NODE_ENV: process.env.NODE_ENV ?? "development",
  ENABLE_PRODUCTION_LOGS:
    process.env.ENABLE_PRODUCTION_LOGS === "true",
} as const;

export type AppEnv = typeof env;

let cachedEnv: AppEnv | null = null;

export function getEnv(): AppEnv {
  if (cachedEnv) {
    return cachedEnv;
  }

  cachedEnv = env;
  return cachedEnv;
}

/**
 * Returns a deployment diagnostic summary without exposing secret values or
 * connection strings. Useful for health-check endpoints and startup logging.
 */
export function getEnvironmentStatus() {
  return {
    mongodb: Boolean(env.MONGODB_URI),
    openai: Boolean(env.OPENAI_API_KEY),
    pinecone: Boolean(
      env.PINECONE_API_KEY && env.PINECONE_INDEX_NAME
    ),
    blob: Boolean(env.BLOB_READ_WRITE_TOKEN),
    storageMode: env.BLOB_READ_WRITE_TOKEN
      ? "vercel-blob"
      : "local-fallback",
    nodeEnv: env.NODE_ENV,
  };
}

import { put as blobPut, del as blobDel } from "@vercel/blob";
import fs from "fs/promises";
import path from "path";
import { env } from "@/lib/env";

const LOCAL_UPLOAD_DIR = path.join(process.cwd(), "uploads");

function isBlobEnabled() {
  return Boolean(env.BLOB_READ_WRITE_TOKEN);
}

export async function storeOriginalFile(
  file: File,
  documentId: string
): Promise<{ fileUrl: string; fileKey: string; contentType: string }> {
  const fileKey = `documents/${documentId}/${file.name}`;
  const contentType = file.type || "application/octet-stream";

  if (isBlobEnabled()) {
    const blob = await blobPut(fileKey, file, {
      access: "public",
      addRandomSuffix: false,
      contentType,
      token: env.BLOB_READ_WRITE_TOKEN ?? undefined,
    });

    return { fileUrl: blob.url, fileKey: blob.pathname, contentType };
  }

  // Local development fallback when no Vercel Blob token is configured.
  const localPath = path.join(LOCAL_UPLOAD_DIR, fileKey);
  await fs.mkdir(path.dirname(localPath), { recursive: true });

  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(localPath, buffer);

  return { fileUrl: `local://${fileKey}`, fileKey, contentType };
}

export async function fetchOriginalFile(
  fileUrl: string,
  fileKey?: string | null
): Promise<Buffer> {
  if (isBlobEnabled() || fileUrl.startsWith("http")) {
    const response = await fetch(fileUrl);

    if (!response.ok) {
      throw new Error(
        `Failed to fetch original file: ${response.status} ${response.statusText}`
      );
    }

    return Buffer.from(await response.arrayBuffer());
  }

  if (fileUrl.startsWith("local://")) {
    const key = fileUrl.replace("local://", "");
    const localPath = path.join(LOCAL_UPLOAD_DIR, key);
    return fs.readFile(localPath);
  }

  if (fileKey) {
    const localPath = path.join(LOCAL_UPLOAD_DIR, fileKey);
    return fs.readFile(localPath);
  }

  throw new Error("Original file is not available for reprocessing");
}

export async function deleteOriginalFile(
  fileUrl: string,
  fileKey?: string | null
): Promise<void> {
  if (isBlobEnabled()) {
    if (fileKey) {
      await blobDel(fileKey, {
        token: env.BLOB_READ_WRITE_TOKEN ?? undefined,
      });
    }
    return;
  }

  const key = fileUrl.startsWith("local://")
    ? fileUrl.replace("local://", "")
    : fileKey;

  if (key) {
    const localPath = path.join(LOCAL_UPLOAD_DIR, key);
    await fs.unlink(localPath).catch(() => {
      // Ignore missing-file errors.
    });
  }
}

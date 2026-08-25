export type TextChunk = {
  text: string;
  chunkIndex: number;
};

export type ChunkingOptions = {
  chunkSize?: number;
  overlap?: number;
};

function getChunkSettings(mimeType?: string): ChunkingOptions {
  switch (mimeType) {
    case "application/pdf":
      // PDFs often have paragraph breaks that are meaningful.
      return { chunkSize: 1000, overlap: 150 };
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      // DOCX files usually have clean paragraph structure.
      return { chunkSize: 1200, overlap: 200 };
    case "text/markdown":
      // Markdown benefits from slightly larger chunks to keep sections together.
      return { chunkSize: 1400, overlap: 200 };
    case "text/plain":
    default:
      return { chunkSize: 1200, overlap: 200 };
  }
}

export function chunkText(
  text: string,
  mimeType?: string,
  options?: ChunkingOptions
): TextChunk[] {
  const settings = options ?? getChunkSettings(mimeType);
  const chunkSize = settings.chunkSize ?? 1200;
  const overlap = settings.overlap ?? 200;

  const cleanedText = text
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!cleanedText) {
    return [];
  }

  const chunks: TextChunk[] = [];

  let start = 0;
  let chunkIndex = 0;

  while (start < cleanedText.length) {
    // Target the chunk size, but never exceed the text length.
    let end = Math.min(start + chunkSize, cleanedText.length);

    if (end < cleanedText.length) {
      // Prefer breaking at a paragraph boundary.
      const paragraphBreak = cleanedText.lastIndexOf("\n\n", end);

      // Only use the paragraph break if it leaves a reasonably sized chunk.
      if (paragraphBreak > start + chunkSize * 0.4) {
        end = paragraphBreak;
      } else {
        // Fall back to the end of a sentence.
        const sentenceEnd = Math.max(
          cleanedText.lastIndexOf(". ", end),
          cleanedText.lastIndexOf("? ", end),
          cleanedText.lastIndexOf("! ", end)
        );

        if (sentenceEnd > start + chunkSize * 0.5) {
          end = sentenceEnd + 1;
        }
      }
    }

    const chunk = cleanedText.slice(start, end).trim();

    if (chunk) {
      chunks.push({
        text: chunk,
        chunkIndex,
      });

      chunkIndex++;
    }

    if (end >= cleanedText.length) {
      break;
    }

    // Advance with overlap, but never backwards.
    const nextStart = end - overlap;
    start = nextStart > start ? nextStart : start + 1;
  }

  return chunks;
}

export function chunkTextWithOptions(
  text: string,
  options: ChunkingOptions
): TextChunk[] {
  return chunkText(text, undefined, options);
}

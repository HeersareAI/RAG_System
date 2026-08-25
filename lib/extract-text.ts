import PDFParser from "pdf2json";
import mammoth from "mammoth";

function parsePdfBuffer(buffer: Buffer): Promise<{ text: string; pageCount: number }> {
  return new Promise((resolve, reject) => {
    const pdfParser = new PDFParser();

    pdfParser.on("pdfParser_dataError", (errData) => {
      reject(
        errData && "parserError" in errData
          ? errData.parserError
          : new Error("Failed to parse PDF")
      );
    });

    pdfParser.on("pdfParser_dataReady", (pdfData) => {
      const pages = pdfData.Pages || [];
      let text = "";

      for (const page of pages) {
        const pageTexts: string[] = [];

        for (const textItem of page.Texts || []) {
          const decoded = (textItem.R || [])
            .map((r: { T?: string }) => decodeURIComponent(r.T || ""))
            .join("");
          pageTexts.push(decoded);
        }

        text += pageTexts.join(" ") + "\n\n";
      }

      resolve({
        text: text.trim(),
        pageCount: pages.length,
      });
    });

    pdfParser.parseBuffer(buffer);
  });
}

export async function extractTextFromBuffer(
  buffer: Buffer,
  mimeType: string
) {
  switch (mimeType) {
    case "application/pdf": {
      return parsePdfBuffer(buffer);
    }

    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document": {
      const result = await mammoth.extractRawText({
        buffer,
      });

      return {
        text: result.value,
        pageCount: null,
      };
    }

    case "text/plain":
    case "text/markdown": {
      return {
        text: buffer.toString("utf-8"),
        pageCount: null,
      };
    }

    default:
      throw new Error("Unsupported file type");
  }
}

export async function extractTextFromFile(file: File) {
  const buffer = Buffer.from(await file.arrayBuffer());
  return extractTextFromBuffer(buffer, file.type);
}

import { openai } from "@/lib/openai";

export async function createEmbeddings(texts: string[]) {
  if (texts.length === 0) {
    return [];
  }

  const response = await openai.embeddings.create({
    model: "text-embedding-3-small",
    input: texts,
  });

  return response.data.map((item) => item.embedding);
}

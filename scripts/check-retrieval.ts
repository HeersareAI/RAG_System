import { config } from "dotenv";
config({ path: ".env.local" });
import { retrieveRelevantChunks } from "../lib/retrieval";

async function main() {
  const documentId = process.argv[2] || "6a8b504718495c5879c38cab";
  const question = process.argv[3] || "Who is Nageeye?";

  console.log(`Document: ${documentId}`);
  console.log(`Question: ${question}`);

  const chunks = await retrieveRelevantChunks(
    question,
    documentId,
    { minScore: 0, maxChunks: 6, queryTopK: 10 }
  );

  console.log(`\nFound ${chunks.length} chunks after ranking\n`);

  chunks.forEach((chunk, index) => {
    console.log(`--- Chunk ${index + 1} ---`);
    console.log(`Score: ${chunk.score.toFixed(4)}`);
    console.log(`Text: ${chunk.text.slice(0, 200)}...`);
    console.log();
  });
}

main().catch(console.error);

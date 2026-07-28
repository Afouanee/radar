import "dotenv/config";
import { readFileSync } from "node:fs";
import { ingestOffer } from "../offers/ingest.js";
import { pool } from "../db/pool.js";

/**
 * Usage:
 *   npm run ingest -- --file offre.txt
 *   npm run ingest -- --text "texte de l'offre colle directement"
 */
async function main() {
  const args = process.argv.slice(2);
  const fileIdx = args.indexOf("--file");
  const textIdx = args.indexOf("--text");

  let rawText: string;
  if (fileIdx !== -1 && args[fileIdx + 1]) {
    rawText = readFileSync(args[fileIdx + 1]!, "utf-8");
  } else if (textIdx !== -1 && args[textIdx + 1]) {
    rawText = args[textIdx + 1]!;
  } else {
    console.error("Usage: npm run ingest -- --file offre.txt   OU   --text \"...\"");
    process.exit(1);
  }

  const offer = await ingestOffer(rawText);
  console.log("Offre ingeree :");
  console.log(JSON.stringify(offer, null, 2));

  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

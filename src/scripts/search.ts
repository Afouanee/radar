import "dotenv/config";
import { searchOffers } from "../offers/search.js";
import { pool } from "../db/pool.js";

/** Usage: npm run search -- "stage IA RAG Paris" */
async function main() {
  const query = process.argv.slice(2).join(" ");
  if (!query) {
    console.error('Usage: npm run search -- "stage IA RAG Paris"');
    process.exit(1);
  }

  const results = await searchOffers(query);
  console.log(`Resultats pour "${query}" :\n`);
  for (const r of results) {
    console.log(`- [${r.distance.toFixed(4)}] ${r.title ?? "?"} @ ${r.company ?? "?"} (${r.location ?? "?"})`);
  }

  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

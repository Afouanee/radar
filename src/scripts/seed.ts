import "dotenv/config";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { pool } from "../db/pool.js";
import { ingestOffer } from "../offers/ingest.js";
import { runMatch } from "../agent/runMatch.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATASET_PATH = path.join(__dirname, "..", "eval", "dataset.json");

type DatasetEntry = { id: string; rawOfferText: string };

/**
 * Peuple la base avec les offres du dataset d'eval : ingestion (extraction
 * + embedding) puis matching complet. Sert a avoir des donnees reelles dans
 * le dashboard sans avoir a coller 18 offres a la main.
 *
 * Usage :
 *   npm run seed            # ingere les offres absentes de la base
 *   npm run seed -- --force # reingere tout, meme si deja present
 *
 * Ce script consomme de vrais credits Mistral (1 extraction + 1 embedding
 * par offre, plus le graphe de matching). Il est idempotent par defaut :
 * une offre dont le texte brut est deja en base est ignoree, pour pouvoir
 * le relancer sans payer deux fois ni dupliquer les lignes.
 */
async function main() {
  const force = process.argv.includes("--force");
  const dataset: DatasetEntry[] = JSON.parse(readFileSync(DATASET_PATH, "utf-8"));

  let ingested = 0;
  let skipped = 0;

  for (const entry of dataset) {
    if (!force) {
      const existing = await pool.query<{ id: string }>(
        `select id from offers where raw_text = $1 limit 1`,
        [entry.rawOfferText],
      );
      if (existing.rows[0]) {
        console.log(`${entry.id}: deja en base, ignore`);
        skipped += 1;
        continue;
      }
    }

    const offer = await ingestOffer(entry.rawOfferText);
    const match = await runMatch(offer.id);
    ingested += 1;
    console.log(
      `${entry.id}: ingere (${offer.id}) - score ${match.score}${match.pitch ? " + accroche" : ""}`,
    );
  }

  console.log(`\n${ingested} offre(s) ingeree(s), ${skipped} ignoree(s).`);

  const cost = await pool.query<{ cost_usd: number; calls: number }>(
    `select coalesce(sum(cost_usd), 0)::float8 as cost_usd, count(*)::int as calls
     from llm_calls where source <> 'eval'`,
  );
  const row = cost.rows[0];
  if (row) {
    console.log(`Cout cumule (hors eval) : $${row.cost_usd.toFixed(4)} sur ${row.calls} appels.`);
  }

  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

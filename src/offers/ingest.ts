import { pool } from "../db/pool.js";
import { recordLlmCall } from "../db/llmCalls.js";
import { embed, toPgVector } from "../mistral/client.js";
import { extractMetadata, type OfferMetadata } from "./extractMetadata.js";

export type IngestedOffer = OfferMetadata & { id: string; createdAt: string };

/**
 * Ingere une offre brute : extraction de metadonnees (LLM structure) +
 * embedding du texte complet (recherche vectorielle) + stockage.
 *
 * On embed le texte BRUT plutot qu'un resume : a l'echelle d'une offre
 * d'emploi (quelques centaines de mots), ca tient largement dans la fenetre
 * de mistral-embed sans chunking, et ca garde toutes les nuances du texte
 * pour la recherche par similarite.
 */
export async function ingestOffer(rawText: string): Promise<IngestedOffer> {
  const extractStart = Date.now();
  const { metadata, usage: extractUsage } = await extractMetadata(rawText);
  const extractMs = Date.now() - extractStart;

  const embedStart = Date.now();
  const { vector, usage: embedUsage } = await embed(rawText);
  const embedMs = Date.now() - embedStart;

  const result = await pool.query<{ id: string; created_at: string }>(
    `insert into offers (raw_text, title, company, location, stack, seniority, embedding)
     values ($1, $2, $3, $4, $5, $6, $7)
     returning id, created_at`,
    [
      rawText,
      metadata.title,
      metadata.company,
      metadata.location,
      metadata.stack,
      metadata.seniority,
      toPgVector(vector),
    ],
  );

  const row = result.rows[0];
  if (!row) {
    throw new Error("Insertion de l'offre echouee : aucune ligne retournee");
  }

  // Enregistre apres l'insert : on a besoin de l'offer_id pour rattacher le
  // cout a l'offre.
  await recordLlmCall({ source: "ingest", usage: extractUsage, durationMs: extractMs, offerId: row.id });
  await recordLlmCall({ source: "ingest", usage: embedUsage, durationMs: embedMs, offerId: row.id });

  return { ...metadata, id: row.id, createdAt: row.created_at };
}

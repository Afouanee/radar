import { pool } from "../db/pool.js";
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
  const metadata = await extractMetadata(rawText);
  const vector = await embed(rawText);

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

  return { ...metadata, id: row.id, createdAt: row.created_at };
}

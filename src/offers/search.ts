import { pool } from "../db/pool.js";
import { recordLlmCall } from "../db/llmCalls.js";
import { embed, toPgVector } from "../mistral/client.js";

export type OfferSearchResult = {
  id: string;
  title: string | null;
  company: string | null;
  location: string | null;
  stack: string[] | null;
  seniority: string | null;
  status: string;
  /** Distance cosinus pgvector : 0 = identique, 2 = oppose. Plus bas = plus proche. */
  distance: number;
};

/**
 * Recherche par similarite vectorielle : la requete libre est embeddee avec
 * le meme modele que les offres, puis on trie par distance cosinus (`<=>`
 * de pgvector, qui utilise l'index HNSW cree sur offers.embedding).
 */
export async function searchOffers(query: string, limit = 5): Promise<OfferSearchResult[]> {
  const embedStart = Date.now();
  const { vector, usage } = await embed(query);
  await recordLlmCall({ source: "search", usage, durationMs: Date.now() - embedStart });

  const result = await pool.query<OfferSearchResult>(
    `select id, title, company, location, stack, seniority, status,
            embedding <=> $1 as distance
     from offers
     order by embedding <=> $1
     limit $2`,
    [toPgVector(vector), limit],
  );

  return result.rows;
}

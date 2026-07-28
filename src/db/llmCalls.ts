import { pool } from "./pool.js";
import type { CallUsage } from "../mistral/client.js";

/** D'ou vient l'appel : sert a separer le cout reel du cout des runs d'eval. */
export type LlmCallSource = "ingest" | "search" | "match" | "eval";

export type RecordLlmCallParams = {
  source: LlmCallSource;
  usage: CallUsage;
  /** Noeud du graphe, uniquement pour source = "match". */
  node?: string;
  durationMs?: number;
  status?: "ok" | "error";
  offerId?: string;
  matchId?: string;
};

/**
 * Enregistre un appel LLM dans llm_calls (registre de cout/latence).
 *
 * Volontairement NON BLOQUANT : si l'insert echoue, on loggue et on
 * continue. Un probleme de journalisation de cout ne doit jamais faire
 * echouer une ingestion ou un match - la donnee metier prime sur sa mesure.
 */
export async function recordLlmCall(params: RecordLlmCallParams): Promise<void> {
  try {
    await pool.query(
      `insert into llm_calls
         (source, node, model, prompt_tokens, completion_tokens, cost_usd, duration_ms, status, offer_id, match_id)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        params.source,
        params.node ?? null,
        params.usage.model,
        params.usage.promptTokens,
        params.usage.completionTokens,
        params.usage.costUsd,
        params.durationMs ?? null,
        params.status ?? "ok",
        params.offerId ?? null,
        params.matchId ?? null,
      ],
    );
  } catch (err) {
    console.warn(`[llm_calls] enregistrement du cout echoue (${params.source}) :`, String(err));
  }
}

import type { MatchState, AgentLogEntry } from "../state.js";
import { extractMetadata } from "../../offers/extractMetadata.js";
import type { CallUsage } from "../../mistral/client.js";

const NODE = "extractRequirements";

/** Champs de cout ajoutes a une entree de log, quand un appel LLM a eu lieu. */
function usageFields(usage: CallUsage) {
  return {
    promptTokens: usage.promptTokens,
    completionTokens: usage.completionTokens,
    costUsd: usage.costUsd,
  };
}

/**
 * Noeud 1 : extrait les exigences structurees de l'offre (reutilise la
 * meme fonction que l'ingestion - un seul endroit qui sait parler au LLM
 * pour cette tache). Retry une fois en cas d'echec de parsing avant de
 * laisser l'erreur remonter : un JSON malforme par le LLM ne doit pas
 * planter tout le graphe au premier essai.
 */
export async function extractRequirementsNode(
  state: MatchState,
): Promise<Partial<MatchState>> {
  const startedAt = new Date().toISOString();
  const start = Date.now();
  const log: AgentLogEntry[] = [];

  try {
    const { metadata, usage } = await extractMetadata(state.rawOfferText);
    log.push({
      node: NODE,
      startedAt,
      durationMs: Date.now() - start,
      status: "ok",
      ...usageFields(usage),
    });
    return { requirements: metadata, log };
  } catch (firstError) {
    try {
      const { metadata, usage } = await extractMetadata(state.rawOfferText);
      log.push({
        node: NODE,
        startedAt,
        durationMs: Date.now() - start,
        status: "retried",
        detail: String(firstError),
        ...usageFields(usage),
      });
      return { requirements: metadata, log };
    } catch (secondError) {
      log.push({
        node: NODE,
        startedAt,
        durationMs: Date.now() - start,
        status: "error",
        detail: String(secondError),
      });
      // Fallback minimal : le graphe continue avec des exigences vides
      // plutot que de tout arreter. scoreMatch saura gerer un requirements
      // pauvre (score bas, reasoning qui le dit).
      return {
        requirements: {
          title: "non extrait",
          company: "non extrait",
          location: "non_precise",
          stack: [],
          seniority: "non_precise",
          contractType: "non precise",
        },
        log,
      };
    }
  }
}

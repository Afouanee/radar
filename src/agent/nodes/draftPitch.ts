import { chatWithUsage, AGENT_MODEL } from "../../mistral/client.js";
import type { MatchState, AgentLogEntry } from "../state.js";

const NODE = "draftPitch";

/**
 * Noeud 3 : redige une accroche courte (2-3 phrases), UNIQUEMENT si le
 * score depasse le seuil (evite de gaspiller un appel LLM sur une offre
 * deja ecartee). Contrainte explicite anti-invention : memes garde-fous
 * que le RAG du stage Cafe Creme (ne citer que des faits du profil).
 */
export async function draftPitchNode(state: MatchState): Promise<Partial<MatchState>> {
  const startedAt = new Date().toISOString();
  const start = Date.now();

  const { response, usage } = await chatWithUsage({
    model: AGENT_MODEL,
    messages: [
      {
        role: "system",
        content:
          "Tu rediges une accroche de candidature de 2 a 3 phrases, en francais, " +
          "a la premiere personne. Regle stricte : ne mentionne QUE des faits " +
          "presents dans le profil fourni (experiences, projets, stack). " +
          "N'invente jamais un chiffre, un projet ou une competence absente du profil. " +
          "Relie explicitement 1-2 elements du profil aux exigences de l'offre.",
      },
      {
        role: "user",
        content: JSON.stringify({
          requirements: state.requirements,
          profile: state.profile,
          scoreReasoning: state.scoreBreakdown?.reasoning,
        }),
      },
    ],
  });

  const pitch = response.choices?.[0]?.message?.content;
  const pitchText = typeof pitch === "string" ? pitch : Array.isArray(pitch) ? "" : "";

  const log: AgentLogEntry[] = [
    {
      node: NODE,
      startedAt,
      durationMs: Date.now() - start,
      status: "ok",
      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
      costUsd: usage.costUsd,
    },
  ];

  return { pitch: pitchText, log };
}

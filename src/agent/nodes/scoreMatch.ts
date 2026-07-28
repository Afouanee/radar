import { z } from "zod";
import { chatWithUsage, AGENT_MODEL } from "../../mistral/client.js";
import type { MatchState, AgentLogEntry, ScoreBreakdown } from "../state.js";

const NODE = "scoreMatch";
const TOOL_NAME = "score_match";

const ScoreSchema = z.object({
  stack: z.number().min(0).max(100),
  seniority: z.number().min(0).max(100),
  location: z.number().min(0).max(100),
  reasoning: z.string(),
});

/**
 * Noeud 2 : compare les exigences extraites au profil et calcule un score
 * global (0-100), avec un detail PAR CRITERE (stack/seniority/location) et
 * un raisonnement textuel court. On refuse volontairement une note opaque :
 * l'interet pedagogique et pratique, c'est de pouvoir dire POURQUOI un score
 * est bas, pas juste "42/100".
 */
export async function scoreMatchNode(state: MatchState): Promise<Partial<MatchState>> {
  const startedAt = new Date().toISOString();
  const start = Date.now();

  const { response, usage } = await chatWithUsage({
    model: AGENT_MODEL,
    messages: [
      {
        role: "system",
        content:
          "Tu compares les exigences d'une offre d'emploi au profil d'un candidat. " +
          "Note chaque critere de 0 a 100 en te basant UNIQUEMENT sur les faits fournis. " +
          "Ne jamais surevaluer par optimisme : si une info manque, note bas et dis-le " +
          "dans le raisonnement plutot que de supposer un match favorable. " +
          "Si l'offre ne mentionne aucune stack technique (poste de pilotage, gestion " +
          "de projet, coordination...), le critere 'seniority' doit refleter l'adequation " +
          "globale du profil au METIER demande (experiences pertinentes, methodologies " +
          "citees comme Agile/SAFe, secteur) et pas seulement l'anciennete : une " +
          "experience concrete et directement liee au poste vaut une note haute meme " +
          "sans stack technique a comparer.",
      },
      {
        role: "user",
        content: JSON.stringify({
          requirements: state.requirements,
          profile: state.profile,
        }),
      },
    ],
    tools: [
      {
        type: "function",
        function: {
          name: TOOL_NAME,
          description: "Enregistre le score de matching detaille",
          parameters: {
            type: "object",
            properties: {
              stack: { type: "number", description: "0-100, recouvrement stack technique" },
              seniority: { type: "number", description: "0-100, adequation niveau d'experience" },
              location: { type: "number", description: "0-100, compatibilite localisation/remote" },
              reasoning: { type: "string", description: "2-3 phrases expliquant les notes" },
            },
            required: ["stack", "seniority", "location", "reasoning"],
          },
        },
      },
    ],
    toolChoice: "any",
  });

  const call = response.choices?.[0]?.message?.toolCalls?.[0];
  if (!call || call.function.name !== TOOL_NAME) {
    throw new Error("Le modele n'a pas appele l'outil de scoring attendu");
  }

  const args =
    typeof call.function.arguments === "string"
      ? JSON.parse(call.function.arguments)
      : call.function.arguments;

  const breakdown: ScoreBreakdown = ScoreSchema.parse(args);
  // Ponderation simple et explicite : stack compte double (c'est le critere
  // le plus discriminant pour un poste dev), seniority et location comptent
  // simple. Assume et documente plutot qu'une moyenne muette.
  //
  // Exception : si l'offre n'a aucune stack technique extraite (ex. poste
  // pilotage/gestion de projet), noter "stack" bas est correct mais le
  // ponderer x2 ecrase artificiellement des criteres seniority/location
  // pourtant pertinents. Dans ce cas on retire stack de la formule plutot
  // que de le laisser dominer un score sur un critere hors-sujet.
  const hasStack = (state.requirements?.stack.length ?? 0) > 0;
  const score = hasStack
    ? Math.round((breakdown.stack * 2 + breakdown.seniority + breakdown.location) / 4)
    : Math.round((breakdown.seniority + breakdown.location) / 2);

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

  return { score, scoreBreakdown: breakdown, log };
}

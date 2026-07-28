import { z } from "zod";
import { chatWithUsage, AGENT_MODEL } from "../mistral/client.js";
import { recordLlmCall } from "../db/llmCalls.js";

const TOOL_NAME = "judge_pitch";

const JudgeSchema = z.object({
  factualAccuracy: z.number().min(1).max(5).describe("L'accroche ne cite que des faits reels du profil"),
  relevance: z.number().min(1).max(5).describe("L'accroche relie bien le profil aux exigences de l'offre"),
  tone: z.number().min(1).max(5).describe("Ton professionnel, ni generique ni exagere"),
  verdict: z.string().describe("Justification courte du jugement"),
});
export type JudgeResult = z.infer<typeof JudgeSchema>;

/**
 * LLM-as-judge : un second appel Mistral, INDEPENDANT de celui qui a genere
 * l'accroche, note la qualite sur 3 criteres. C'est une evaluation
 * automatique imparfaite (le juge peut se tromper, ou partager les biais du
 * modele qui a redige) mais elle permet de detecter une regression massive
 * quand on change un prompt, sans relire chaque accroche a la main.
 *
 * Limite connue a documenter : un LLM-juge tend a etre indulgent avec des
 * textes qui "sonnent bien" meme factuellement faux si le mensonge est
 * plausible - d'ou le critere factualAccuracy separe et le dataset annote
 * a la main en complement (jamais du 100% LLM-as-judge seul).
 */
export async function judgePitch(params: {
  pitch: string;
  offerText: string;
  profile: Record<string, unknown>;
}): Promise<JudgeResult> {
  const start = Date.now();
  const { response, usage } = await chatWithUsage({
    model: AGENT_MODEL,
    messages: [
      {
        role: "system",
        content:
          "Tu es un evaluateur strict d'accroches de candidature. Verifie particulierement " +
          "que chaque fait mentionne (projet, chiffre, techno) existe reellement dans le " +
          "profil fourni. Un fait invente doit faire chuter factualAccuracy a 1 ou 2, " +
          "meme si le texte est bien ecrit par ailleurs.",
      },
      {
        role: "user",
        content: JSON.stringify({
          pitch: params.pitch,
          offerText: params.offerText,
          profile: params.profile,
        }),
      },
    ],
    tools: [
      {
        type: "function",
        function: {
          name: TOOL_NAME,
          description: "Enregistre le jugement de l'accroche",
          parameters: {
            type: "object",
            properties: {
              factualAccuracy: { type: "number", description: "1-5" },
              relevance: { type: "number", description: "1-5" },
              tone: { type: "number", description: "1-5" },
              verdict: { type: "string" },
            },
            required: ["factualAccuracy", "relevance", "tone", "verdict"],
          },
        },
      },
    ],
    toolChoice: "any",
  });

  // source "eval" : ce cout est reel mais ne doit pas etre compte comme du
  // cout de recherche d'emploi dans le dashboard (voir les requetes /dashboard/cost).
  await recordLlmCall({ source: "eval", usage, durationMs: Date.now() - start });

  const call = response.choices?.[0]?.message?.toolCalls?.[0];
  if (!call || call.function.name !== TOOL_NAME) {
    throw new Error("Le juge n'a pas appele l'outil attendu");
  }

  const args =
    typeof call.function.arguments === "string"
      ? JSON.parse(call.function.arguments)
      : call.function.arguments;

  return JudgeSchema.parse(args);
}

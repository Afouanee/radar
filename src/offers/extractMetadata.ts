import { z } from "zod";
import { chatWithUsage, AGENT_MODEL, type CallUsage } from "../mistral/client.js";

/**
 * Metadonnees structurees extraites d'une offre brute, via function calling
 * (le LLM ne repond pas en texte libre : il remplit un schema JSON strict,
 * ce qui evite le parsing fragile de reponse texte).
 */
export const OfferMetadataSchema = z.object({
  title: z.string().describe("Intitule du poste, ex: 'Développeur Full Stack IA'"),
  company: z.string().describe("Nom de l'entreprise"),
  location: z.string().describe("Ville ou 'Remote', ou 'Non precise' si absent"),
  stack: z.array(z.string()).describe("Technologies mentionnees, ex: ['TypeScript', 'React', 'PostgreSQL']"),
  seniority: z
    .enum(["stage", "alternance", "junior", "confirme", "senior", "non_precise"])
    .describe("Niveau d'experience recherche"),
  contractType: z.string().describe("Type de contrat: CDI, stage, alternance, CDD, freelance, non precise"),
});
export type OfferMetadata = z.infer<typeof OfferMetadataSchema>;

const TOOL_NAME = "extract_offer_metadata";

export type ExtractMetadataResult = { metadata: OfferMetadata; usage: CallUsage };

export async function extractMetadata(rawText: string): Promise<ExtractMetadataResult> {
  const { response, usage } = await chatWithUsage({
    model: AGENT_MODEL,
    messages: [
      {
        role: "system",
        content:
          "Tu extrais des metadonnees structurees d'une offre d'emploi. " +
          "N'invente jamais une information absente du texte : utilise 'non_precise' " +
          "ou une liste vide plutot que de deviner.",
      },
      { role: "user", content: rawText },
    ],
    tools: [
      {
        type: "function",
        function: {
          name: TOOL_NAME,
          description: "Enregistre les metadonnees structurees extraites de l'offre",
          parameters: {
            type: "object",
            properties: {
              title: { type: "string" },
              company: { type: "string" },
              location: { type: "string" },
              stack: { type: "array", items: { type: "string" } },
              seniority: {
                type: "string",
                enum: ["stage", "alternance", "junior", "confirme", "senior", "non_precise"],
              },
              contractType: { type: "string" },
            },
            required: ["title", "company", "location", "stack", "seniority", "contractType"],
          },
        },
      },
    ],
    toolChoice: "any",
  });

  const call = response.choices?.[0]?.message?.toolCalls?.[0];
  if (!call || call.function.name !== TOOL_NAME) {
    throw new Error("Le modele n'a pas appele l'outil d'extraction attendu");
  }

  const args =
    typeof call.function.arguments === "string"
      ? JSON.parse(call.function.arguments)
      : call.function.arguments;

  return { metadata: OfferMetadataSchema.parse(args), usage };
}

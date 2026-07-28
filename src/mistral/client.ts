import { Mistral } from "@mistralai/mistralai";
import type {
  ChatCompletionRequest,
  ChatCompletionResponse,
  UsageInfo,
} from "@mistralai/mistralai/models/components/index.js";
import { priceFor } from "./pricing.js";

const apiKey = process.env.MISTRAL_API_KEY;
if (!apiKey) {
  throw new Error("MISTRAL_API_KEY manquant - copier .env.example vers .env et le remplir");
}

export const mistral = new Mistral({ apiKey });

export const EMBED_MODEL = "mistral-embed";
export const AGENT_MODEL = "mistral-small-latest";

/**
 * Consommation normalisee d'un appel LLM. Le SDK type promptTokens et
 * completionTokens comme optionnels : on ramene a 0 ICI, une seule fois,
 * plutot que de repeter le "?? 0" sur chaque site d'appel.
 */
export type CallUsage = {
  model: string;
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
};

export type ChatWithUsage = {
  response: ChatCompletionResponse;
  usage: CallUsage;
};

function toCallUsage(model: string, usage: UsageInfo | undefined): CallUsage {
  const promptTokens = usage?.promptTokens ?? 0;
  const completionTokens = usage?.completionTokens ?? 0;
  return {
    model,
    promptTokens,
    completionTokens,
    costUsd: priceFor(model, promptTokens, completionTokens),
  };
}

/**
 * Appel chat + mesure de consommation. Volontairement SANS try/catch : une
 * erreur reseau ou API doit remonter telle quelle a l'appelant, qui seul
 * sait s'il faut retry. Un catch ici masquerait l'echec derriere un usage
 * a zero.
 *
 * On lit response.model et non le modele demande : l'API resout l'alias
 * "mistral-small-latest" en version datee, et c'est cette version-la qu'on
 * veut tracer pour attribuer un cout.
 */
export async function chatWithUsage(request: ChatCompletionRequest): Promise<ChatWithUsage> {
  const response = await mistral.chat.complete(request);
  return { response, usage: toCallUsage(response.model, response.usage) };
}

export type EmbedResult = { vector: number[]; usage: CallUsage };

/** Vecteur d'embedding pour un texte. mistral-embed produit des vecteurs de dimension 1024. */
export async function embed(text: string): Promise<EmbedResult> {
  const res = await mistral.embeddings.create({
    model: EMBED_MODEL,
    inputs: [text],
  });
  const vector = res.data[0]?.embedding;
  if (!vector) {
    throw new Error("Reponse d'embedding vide depuis Mistral");
  }
  return { vector, usage: toCallUsage(res.model, res.usage) };
}

/** pgvector attend le format texte "[0.1,0.2,...]" pour un insert/param. */
export function toPgVector(vector: number[]): string {
  return `[${vector.join(",")}]`;
}

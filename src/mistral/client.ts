import { Mistral } from "@mistralai/mistralai";

const apiKey = process.env.MISTRAL_API_KEY;
if (!apiKey) {
  throw new Error("MISTRAL_API_KEY manquant - copier .env.example vers .env et le remplir");
}

export const mistral = new Mistral({ apiKey });

export const EMBED_MODEL = "mistral-embed";
export const AGENT_MODEL = "mistral-small-latest";

/** Vecteur d'embedding pour un texte. mistral-embed produit des vecteurs de dimension 1024. */
export async function embed(text: string): Promise<number[]> {
  const res = await mistral.embeddings.create({
    model: EMBED_MODEL,
    inputs: [text],
  });
  const vector = res.data[0]?.embedding;
  if (!vector) {
    throw new Error("Reponse d'embedding vide depuis Mistral");
  }
  return vector;
}

/** pgvector attend le format texte "[0.1,0.2,...]" pour un insert/param. */
export function toPgVector(vector: number[]): string {
  return `[${vector.join(",")}]`;
}

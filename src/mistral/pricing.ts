/**
 * Tarifs Mistral en USD par MILLION de tokens.
 *
 * Source : https://mistral.ai/pricing/api/ - releve le 2026-07-28.
 * Ces prix changent : le cout stocke en base est un ESTIME calcule au moment
 * de l'appel, jamais une facture. La source de verite reste la console de
 * facturation Mistral. Pour mettre a jour un tarif, editer CE tableau
 * uniquement - aucun autre fichier ne contient de prix.
 */
export type ModelPrice = {
  inputPerMillion: number;
  outputPerMillion: number;
};

const PRICES: Record<string, ModelPrice> = {
  "mistral-small-latest": { inputPerMillion: 0.15, outputPerMillion: 0.6 },
  "mistral-embed": { inputPerMillion: 0.1, outputPerMillion: 0 },
};

/** Tarif de repli pour un modele inconnu : 0, mais on previent (voir resolvePrice). */
const UNKNOWN_MODEL_PRICE: ModelPrice = { inputPerMillion: 0, outputPerMillion: 0 };

const warnedModels = new Set<string>();

/** Cout estime d'un appel, en USD. */
export function priceFor(model: string, promptTokens: number, completionTokens: number): number {
  const price = resolvePrice(model);
  return (
    (promptTokens * price.inputPerMillion) / 1_000_000 +
    (completionTokens * price.outputPerMillion) / 1_000_000
  );
}

/**
 * L'API renvoie un nom de modele resolu ("mistral-small-2506") la ou on a
 * demande un alias ("mistral-small-latest") : on retombe sur la famille
 * connue plutot que de facturer 0 silencieusement.
 */
function resolvePrice(model: string): ModelPrice {
  const exact = PRICES[model];
  if (exact) return exact;

  for (const [known, price] of Object.entries(PRICES)) {
    const family = known.replace(/-latest$/, "");
    if (model.startsWith(family)) return price;
  }

  if (!warnedModels.has(model)) {
    warnedModels.add(model);
    console.warn(`[pricing] modele inconnu "${model}" - cout compte comme 0, ajouter son tarif dans pricing.ts`);
  }
  return UNKNOWN_MODEL_PRICE;
}

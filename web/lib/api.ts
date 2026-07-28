/**
 * Types miroirs des reponses de l'API Express. Volontairement en snake_case :
 * ce sont les lignes renvoyees telles quelles par pg, on ne re-mappe pas
 * pour le plaisir - moins de code entre la base et l'ecran, moins d'endroits
 * ou une colonne renommee passe inapercue.
 */
export type DashboardOffer = {
  id: string;
  title: string | null;
  company: string | null;
  location: string | null;
  status: OfferStatus;
  created_at: string;
  score: number | null;
  pitch: string | null;
  matched_at: string | null;
};

export const OFFER_STATUSES = [
  "to_review",
  "applied",
  "followed_up",
  "rejected",
  "discarded",
] as const;

export type OfferStatus = (typeof OFFER_STATUSES)[number];

export const STATUS_LABELS: Record<OfferStatus, string> = {
  to_review: "A traiter",
  applied: "Postule",
  followed_up: "Relance",
  rejected: "Refuse",
  discarded: "Ecarte",
};

export type CostPoint = {
  day: string;
  cost_usd: number;
  prompt_tokens: number;
  completion_tokens: number;
  calls: number;
};

export type CostTotal = {
  cost_usd: number;
  eval_cost_usd: number;
  calls: number;
  since: string | null;
};

export type NodeStat = {
  node: string;
  calls: number;
  avg_duration_ms: number | null;
  p95_duration_ms: number | null;
  cost_usd: number;
  error_count: number;
};

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`/api${path}`);
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? `${res.status} sur ${path}`);
  }
  return (await res.json()) as T;
}

export const api = {
  offers: () => getJson<DashboardOffer[]>("/dashboard/offers"),
  cost: (days = 30) => getJson<CostPoint[]>(`/dashboard/cost?days=${days}`),
  costTotal: () => getJson<CostTotal>("/dashboard/cost/total"),
  nodeStats: (days = 7) => getJson<NodeStat[]>(`/dashboard/node-stats?days=${days}`),

  async setStatus(id: string, status: OfferStatus): Promise<DashboardOffer> {
    const res = await fetch(`/api/offers/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      throw new Error(body?.error ?? `Mise a jour du statut echouee (${res.status})`);
    }
    return (await res.json()) as DashboardOffer;
  },
};

/** Le cout d'un appel se compte en fractions de centime : 4 decimales minimum. */
export function formatUsd(value: number): string {
  return `$${value.toFixed(4)}`;
}

export function formatMs(value: number | null): string {
  if (value === null) return "-";
  return `${Math.round(value)} ms`;
}

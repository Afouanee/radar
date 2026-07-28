"use client";

import { useEffect, useState } from "react";
import {
  api,
  formatUsd,
  OFFER_STATUSES,
  STATUS_LABELS,
  type CostTotal,
  type DashboardOffer,
  type OfferStatus,
} from "@/lib/api";

/** Vert au-dessus du seuil d'accroche (55), orange au-dessus de 30, gris sinon. */
function scoreClass(score: number | null): string {
  if (score === null) return "text-neutral-400";
  if (score >= 55) return "text-emerald-600 dark:text-emerald-400";
  if (score >= 30) return "text-amber-600 dark:text-amber-400";
  return "text-neutral-500";
}

export default function OffersPage() {
  const [offers, setOffers] = useState<DashboardOffer[] | null>(null);
  const [total, setTotal] = useState<CostTotal | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.offers(), api.costTotal()])
      .then(([o, t]) => {
        // Tri par score decroissant : l'outil sert a trier des candidatures,
        // les meilleurs matchs doivent etre en haut. Une offre sans match
        // (score null) passe en dernier plutot que d'etre traitee comme 0.
        setOffers(
          [...o].sort((a, b) => (b.score ?? -1) - (a.score ?? -1)),
        );
        setTotal(t);
      })
      .catch((err: unknown) => setError(String(err)));
  }, []);

  async function changeStatus(id: string, status: OfferStatus) {
    // Mise a jour optimiste : l'ecran repond tout de suite, et on remet
    // l'ancienne valeur si l'API refuse.
    const previous = offers;
    setOffers((current) => current?.map((o) => (o.id === id ? { ...o, status } : o)) ?? current);
    try {
      await api.setStatus(id, status);
    } catch (err: unknown) {
      setOffers(previous);
      setError(String(err));
    }
  }

  if (error) {
    return (
      <div className="rounded border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
        <p className="font-medium">Impossible de charger les offres.</p>
        <p className="mt-1 font-mono text-xs">{error}</p>
        <p className="mt-2">
          Verifie que l&apos;API tourne : <code>npm run dev</code> a la racine du projet.
        </p>
      </div>
    );
  }

  if (!offers) return <p className="text-sm text-neutral-500">Chargement...</p>;

  if (offers.length === 0) {
    return (
      <div className="rounded border border-neutral-200 p-6 text-sm dark:border-neutral-800">
        <p className="font-medium">Aucune offre en base.</p>
        <p className="mt-1 text-neutral-600 dark:text-neutral-400">
          Lance <code>npm run seed</code> pour ingerer le jeu d&apos;offres du dataset d&apos;eval.
        </p>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-baseline justify-between gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">Offres</h1>
        {total && (
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {offers.length} offres &middot; {`${formatUsd(total.cost_usd)} d'API cumules`}
          </p>
        )}
      </div>

      <ul className="space-y-2">
        {offers.map((offer) => (
          <li
            key={offer.id}
            className="rounded border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium">{offer.title ?? "Sans titre"}</p>
                <p className="text-sm text-neutral-600 dark:text-neutral-400">
                  {[offer.company, offer.location].filter(Boolean).join(" - ") || "Non precise"}
                </p>
              </div>
              <div className="flex items-center gap-4">
                <span className={`text-xl font-semibold tabular-nums ${scoreClass(offer.score)}`}>
                  {offer.score ?? "-"}
                </span>
                <select
                  value={offer.status}
                  onChange={(e) => changeStatus(offer.id, e.target.value as OfferStatus)}
                  className="rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-700"
                >
                  {OFFER_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {offer.pitch && (
              <div className="mt-3">
                <button
                  onClick={() => setExpanded(expanded === offer.id ? null : offer.id)}
                  className="text-sm text-neutral-600 underline dark:text-neutral-400"
                >
                  {expanded === offer.id ? "Masquer l'accroche" : "Voir l'accroche"}
                </button>
                {expanded === offer.id && (
                  <p className="mt-2 whitespace-pre-wrap rounded bg-neutral-50 p-3 text-sm dark:bg-neutral-950">
                    {offer.pitch}
                  </p>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Title,
  Tooltip,
} from "chart.js";
import { Bar } from "react-chartjs-2";
import {
  api,
  formatMs,
  formatUsd,
  type CostPoint,
  type CostTotal,
  type NodeStat,
} from "@/lib/api";

// Barres et non courbe : a faible volume le graphe n'a souvent qu'un ou deux
// jours de donnees, et une courbe a un seul point n'affiche aucune ligne.
ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
      <p className="text-xs uppercase tracking-wide text-neutral-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-neutral-500">{hint}</p>}
    </div>
  );
}

export default function ObservabilitePage() {
  const [cost, setCost] = useState<CostPoint[] | null>(null);
  const [total, setTotal] = useState<CostTotal | null>(null);
  const [nodes, setNodes] = useState<NodeStat[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.cost(30), api.costTotal(), api.nodeStats(7)])
      .then(([c, t, n]) => {
        setCost(c);
        setTotal(t);
        setNodes(n);
      })
      .catch((err: unknown) => setError(String(err)));
  }, []);

  if (error) {
    return (
      <div className="rounded border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
        <p className="font-medium">Impossible de charger les metriques.</p>
        <p className="mt-1 font-mono text-xs">{error}</p>
      </div>
    );
  }

  if (!cost || !total || !nodes) return <p className="text-sm text-neutral-500">Chargement...</p>;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Observabilite</h1>
        <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-400">
          Cout et latence par etape de l&apos;agent. Le cout est un estime calcule au moment de
          l&apos;appel (voir <code>src/mistral/pricing.ts</code>), pas une facture.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat
          label="Cout cumule"
          value={formatUsd(total.cost_usd)}
          hint={`${total.calls} appels LLM`}
        />
        <Stat
          label="Dont eval"
          value={formatUsd(total.eval_cost_usd)}
          hint="Isole : ce n'est pas du cout de candidature"
        />
        <Stat
          label="Depuis"
          value={total.since ? new Date(total.since).toLocaleDateString("fr-FR") : "-"}
        />
      </div>

      <section>
        <h2 className="mb-3 text-lg font-medium">Cout par jour (30 derniers jours)</h2>
        {cost.length === 0 ? (
          <p className="text-sm text-neutral-500">Aucun appel sur la periode.</p>
        ) : (
          <div className="rounded border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900">
            <Bar
              data={{
                labels: cost.map((p) => new Date(p.day).toLocaleDateString("fr-FR")),
                datasets: [
                  {
                    label: "Cout USD",
                    data: cost.map((p) => p.cost_usd),
                    backgroundColor: "rgba(16, 185, 129, 0.65)",
                    borderColor: "rgb(16, 185, 129)",
                    borderWidth: 1,
                    maxBarThickness: 64,
                  },
                ],
              }}
              options={{
                responsive: true,
                plugins: {
                  legend: { display: false },
                  tooltip: {
                    callbacks: {
                      label: (ctx) => {
                        const point = cost[ctx.dataIndex];
                        if (!point) return "";
                        return `${formatUsd(point.cost_usd)} - ${point.calls} appels`;
                      },
                    },
                  },
                },
                scales: {
                  y: {
                    beginAtZero: true,
                    ticks: { callback: (v) => `$${Number(v).toFixed(4)}` },
                  },
                },
              }}
            />
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-medium">Par etape (7 derniers jours)</h2>
        {nodes.length === 0 ? (
          <p className="text-sm text-neutral-500">Aucun appel sur la periode.</p>
        ) : (
          <div className="overflow-x-auto rounded border border-neutral-200 dark:border-neutral-800">
            <table className="w-full text-sm">
              <thead className="bg-neutral-100 text-left dark:bg-neutral-900">
                <tr>
                  <th className="px-4 py-2 font-medium">Etape</th>
                  <th className="px-4 py-2 text-right font-medium">Appels</th>
                  <th className="px-4 py-2 text-right font-medium">Latence moy.</th>
                  <th className="px-4 py-2 text-right font-medium">p95</th>
                  <th className="px-4 py-2 text-right font-medium">Cout</th>
                  <th className="px-4 py-2 text-right font-medium">Erreurs</th>
                </tr>
              </thead>
              <tbody className="bg-white dark:bg-neutral-950">
                {nodes.map((n) => (
                  <tr key={n.node} className="border-t border-neutral-200 dark:border-neutral-800">
                    <td className="px-4 py-2 font-mono text-xs">{n.node}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{n.calls}</td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {formatMs(n.avg_duration_ms)}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">
                      {formatMs(n.p95_duration_ms)}
                    </td>
                    <td className="px-4 py-2 text-right tabular-nums">{formatUsd(n.cost_usd)}</td>
                    <td
                      className={`px-4 py-2 text-right tabular-nums ${
                        n.error_count > 0 ? "text-red-600 dark:text-red-400" : ""
                      }`}
                    >
                      {n.error_count}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-2 text-xs text-neutral-500">
          Limite connue : seul <code>extractRequirements</code> sait remonter un statut d&apos;erreur
          (il gere un retry). Une erreur dans <code>scoreMatch</code> ou <code>draftPitch</code>{" "}
          arrete le graphe sans etre comptee ici.
        </p>
      </section>
    </div>
  );
}

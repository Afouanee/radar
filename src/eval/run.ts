import "dotenv/config";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { buildMatchGraph } from "../agent/graph.js";
import { judgePitch } from "./judge.js";
import type { MatchState } from "../agent/state.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATASET_PATH = path.join(__dirname, "dataset.json");
const RESULTS_DIR = path.join(__dirname, "results");
const PROFILE_PATH = path.join(__dirname, "..", "profile", "profile.json");

type DatasetEntry = {
  id: string;
  rawOfferText: string;
  expectedScoreRange: [number, number];
  expectedGoodMatch: boolean;
  pitchShouldMention: string[];
};

type EvalRunResult = {
  id: string;
  score: number | null;
  expectedScoreRange: [number, number];
  withinExpectedRange: boolean;
  pitch: string | null;
  judge: Awaited<ReturnType<typeof judgePitch>> | null;
  durationMs: number;
};

/**
 * Fait tourner l'agent complet sur chaque entree du dataset annote, compare
 * le score obtenu a la fourchette attendue (tolerance : une fourchette,
 * pas une valeur exacte, parce qu'un LLM n'est pas deterministe a 100%),
 * et fait juger les accroches generees par un second appel LLM.
 *
 * Le resultat est ecrit dans un fichier horodate (results/) pour pouvoir
 * comparer deux runs avant/apres un changement de prompt - c'est le
 * "regression testing" pour un systeme non deterministe : on ne s'attend
 * pas a un resultat identique bit a bit, mais a une distribution stable.
 */
async function main() {
  const dataset: DatasetEntry[] = JSON.parse(readFileSync(DATASET_PATH, "utf-8"));
  const profile = JSON.parse(readFileSync(PROFILE_PATH, "utf-8"));
  const graph = buildMatchGraph();

  const results: EvalRunResult[] = [];

  for (const entry of dataset) {
    const start = Date.now();
    const finalState = (await graph.invoke({
      rawOfferText: entry.rawOfferText,
      profile,
    })) as MatchState;

    const withinExpectedRange =
      finalState.score !== null &&
      finalState.score >= entry.expectedScoreRange[0] &&
      finalState.score <= entry.expectedScoreRange[1];

    let judge: EvalRunResult["judge"] = null;
    if (finalState.pitch) {
      judge = await judgePitch({
        pitch: finalState.pitch,
        offerText: entry.rawOfferText,
        profile,
      });
    }

    results.push({
      id: entry.id,
      score: finalState.score,
      expectedScoreRange: entry.expectedScoreRange,
      withinExpectedRange,
      pitch: finalState.pitch,
      judge,
      durationMs: Date.now() - start,
    });

    console.log(
      `${entry.id}: score=${finalState.score} attendu=[${entry.expectedScoreRange.join(",")}] ${
        withinExpectedRange ? "OK" : "HORS FOURCHETTE"
      }`,
    );
  }

  const inRangeCount = results.filter((r) => r.withinExpectedRange).length;
  const accuracyPct = Math.round((inRangeCount / results.length) * 100);

  const judgedResults = results.filter((r) => r.judge !== null);
  const avgFactualAccuracy = judgedResults.length
    ? judgedResults.reduce((sum, r) => sum + (r.judge?.factualAccuracy ?? 0), 0) / judgedResults.length
    : null;

  console.log(`\nPrecision du score (dans la fourchette attendue) : ${accuracyPct}% (${inRangeCount}/${results.length})`);
  if (avgFactualAccuracy !== null) {
    console.log(`Fidelite factuelle moyenne des accroches (juge LLM) : ${avgFactualAccuracy.toFixed(2)}/5`);
  }

  mkdirSync(RESULTS_DIR, { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outPath = path.join(RESULTS_DIR, `eval-${timestamp}.json`);
  writeFileSync(
    outPath,
    JSON.stringify({ accuracyPct, avgFactualAccuracy, results }, null, 2),
    "utf-8",
  );
  console.log(`\nResultats ecrits dans ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

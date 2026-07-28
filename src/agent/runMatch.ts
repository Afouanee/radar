import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { pool } from "../db/pool.js";
import { recordLlmCall } from "../db/llmCalls.js";
import { AGENT_MODEL } from "../mistral/client.js";
import { buildMatchGraph } from "./graph.js";
import type { MatchState } from "./state.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROFILE_PATH = path.join(__dirname, "..", "profile", "profile.json");

function loadProfile(): Record<string, unknown> {
  return JSON.parse(readFileSync(PROFILE_PATH, "utf-8"));
}

/**
 * Enregistre (ou reutilise) un snapshot du profil courant, pour tracer avec
 * quelle version du CV un match a ete calcule.
 */
async function getOrCreateProfileSnapshot(profile: Record<string, unknown>): Promise<string> {
  const existing = await pool.query<{ id: string }>(
    `select id from profile_snapshots where profile_json = $1::jsonb order by created_at desc limit 1`,
    [JSON.stringify(profile)],
  );
  if (existing.rows[0]) return existing.rows[0].id;

  const inserted = await pool.query<{ id: string }>(
    `insert into profile_snapshots (profile_json) values ($1::jsonb) returning id`,
    [JSON.stringify(profile)],
  );
  const row = inserted.rows[0];
  if (!row) throw new Error("Snapshot du profil non cree");
  return row.id;
}

export type RunMatchResult = MatchState & { matchId: string };

/** Execute le graphe sur une offre deja ingeree et persiste le resultat. */
export async function runMatch(offerId: string): Promise<RunMatchResult> {
  const offerRow = await pool.query<{ raw_text: string }>(
    `select raw_text from offers where id = $1`,
    [offerId],
  );
  const offer = offerRow.rows[0];
  if (!offer) throw new Error(`Offre ${offerId} introuvable`);

  const profile = loadProfile();
  const snapshotId = await getOrCreateProfileSnapshot(profile);

  const graph = buildMatchGraph();
  const finalState = (await graph.invoke({
    rawOfferText: offer.raw_text,
    profile,
  })) as MatchState;

  const inserted = await pool.query<{ id: string }>(
    `insert into matches (offer_id, profile_snapshot_id, requirements, score, score_breakdown, pitch, agent_log)
     values ($1, $2, $3::jsonb, $4, $5::jsonb, $6, $7::jsonb)
     returning id`,
    [
      offerId,
      snapshotId,
      JSON.stringify(finalState.requirements),
      finalState.score ?? 0,
      JSON.stringify(finalState.scoreBreakdown),
      finalState.pitch,
      JSON.stringify(finalState.log),
    ],
  );

  const row = inserted.rows[0];
  if (!row) throw new Error("Insertion du match echouee");

  // Une ligne llm_calls par noeud ayant reellement appele le LLM (un noeud
  // sans costUsd n'en a pas fait, ex: extraction en echec total).
  for (const entry of finalState.log) {
    if (entry.costUsd === undefined) continue;
    await recordLlmCall({
      source: "match",
      node: entry.node,
      usage: {
        model: AGENT_MODEL,
        promptTokens: entry.promptTokens ?? 0,
        completionTokens: entry.completionTokens ?? 0,
        costUsd: entry.costUsd,
      },
      durationMs: entry.durationMs,
      status: entry.status === "error" ? "error" : "ok",
      offerId,
      matchId: row.id,
    });
  }

  return { ...finalState, matchId: row.id };
}

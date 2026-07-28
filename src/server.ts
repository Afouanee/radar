import "dotenv/config";
import express from "express";
import { pool } from "./db/pool.js";
import { ingestOffer } from "./offers/ingest.js";
import { searchOffers } from "./offers/search.js";
import { runMatch } from "./agent/runMatch.js";

const app = express();
app.use(express.json({ limit: "1mb" }));

app.post("/offers", async (req, res) => {
  const rawText = req.body?.rawText;
  if (typeof rawText !== "string" || rawText.trim().length < 20) {
    return res.status(400).json({ error: "rawText requis (texte de l'offre, min 20 caracteres)" });
  }
  try {
    const offer = await ingestOffer(rawText);
    res.status(201).json(offer);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get("/offers/search", async (req, res) => {
  const q = req.query.q;
  if (typeof q !== "string" || !q.trim()) {
    return res.status(400).json({ error: "parametre q requis" });
  }
  try {
    const results = await searchOffers(q, Number(req.query.limit) || 5);
    res.json(results);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post("/offers/:id/match", async (req, res) => {
  try {
    const result = await runMatch(req.params.id);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

const OFFER_STATUSES = ["to_review", "applied", "followed_up", "rejected", "discarded"] as const;
type OfferStatus = (typeof OFFER_STATUSES)[number];

function isOfferStatus(value: unknown): value is OfferStatus {
  return typeof value === "string" && (OFFER_STATUSES as readonly string[]).includes(value);
}

/**
 * Met a jour le statut de candidature. On valide contre la meme liste que
 * la contrainte CHECK en base : sans ca, une valeur invalide donnerait un
 * 500 avec une erreur Postgres brute au lieu d'un 400 explicite.
 */
app.patch("/offers/:id", async (req, res) => {
  const status = req.body?.status;
  if (!isOfferStatus(status)) {
    return res
      .status(400)
      .json({ error: `status invalide - valeurs admises : ${OFFER_STATUSES.join(", ")}` });
  }
  try {
    const result = await pool.query(
      `update offers set status = $1 where id = $2
       returning id, title, company, location, status, created_at`,
      [status, req.params.id],
    );
    const row = result.rows[0];
    if (!row) return res.status(404).json({ error: "Offre introuvable" });
    res.json(row);
  } catch (err) {
    // Un uuid malforme fait echouer le cast Postgres (22P02) et tombe ici
    // en 500 plutot qu'en 404 - acceptable pour un outil perso.
    res.status(500).json({ error: String(err) });
  }
});

/**
 * Vue "dashboard" : liste des offres avec leur dernier match, plus des
 * agregats simples de latence/cout par noeud d'agent - l'observabilite
 * dont un poste IA/MLOps attend la preuve, au-dela du dashboard "usage
 * produit" deja fait au stage.
 */
app.get("/dashboard/offers", async (_req, res) => {
  try {
    const result = await pool.query(`
      select
        o.id, o.title, o.company, o.location, o.status, o.created_at,
        m.score, m.pitch, m.created_at as matched_at
      from offers o
      left join lateral (
        select score, pitch, created_at
        from matches
        where matches.offer_id = o.id
        order by created_at desc
        limit 1
      ) m on true
      order by o.created_at desc
    `);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get("/dashboard/agent-stats", async (_req, res) => {
  try {
    const result = await pool.query(`
      select
        log_entry ->> 'node' as node,
        count(*)::int as calls,
        avg((log_entry ->> 'durationMs')::numeric)::float8 as avg_duration_ms,
        sum(case when log_entry ->> 'status' = 'error' then 1 else 0 end)::int as error_count
      from matches, jsonb_array_elements(agent_log) as log_entry
      group by log_entry ->> 'node'
      order by node
    `);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

/** Borne le parametre ?days= : evite un scan illimite via l'URL. */
function parseDays(raw: unknown, fallback: number): number {
  const days = Number(raw);
  if (!Number.isFinite(days) || days < 1) return fallback;
  return Math.min(Math.floor(days), 365);
}

/**
 * Cout par jour. Les casts ::int / ::float8 sont volontaires : pg renvoie
 * les bigint (count) et numeric (sum/avg) sous forme de CHAINES pour ne pas
 * perdre de precision, ce qui casse silencieusement toute arithmetique et
 * tout graphique cote client. On caste en SQL plutot que d'enregistrer un
 * parseur pg global, qui agirait sur toute l'application.
 *
 * Les appels d'eval sont exclus : ce sont de vrais euros depenses, mais pas
 * du cout de recherche d'emploi - les melanger fausserait la lecture.
 */
app.get("/dashboard/cost", async (req, res) => {
  const days = parseDays(req.query.days, 30);
  try {
    const result = await pool.query(
      `select
         date_trunc('day', created_at)::date as day,
         sum(cost_usd)::float8 as cost_usd,
         sum(prompt_tokens)::int as prompt_tokens,
         sum(completion_tokens)::int as completion_tokens,
         count(*)::int as calls
       from llm_calls
       where source <> 'eval'
         and created_at >= now() - ($1 || ' days')::interval
       group by 1
       order by 1`,
      [days],
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

/** Total cumule, eval comprise mais isolee, pour savoir ce qui a ete depense en tout. */
app.get("/dashboard/cost/total", async (_req, res) => {
  try {
    const result = await pool.query(`
      select
        coalesce(sum(cost_usd) filter (where source <> 'eval'), 0)::float8 as cost_usd,
        coalesce(sum(cost_usd) filter (where source = 'eval'), 0)::float8 as eval_cost_usd,
        count(*)::int as calls,
        min(created_at) as since
      from llm_calls
    `);
    res.json(result.rows[0] ?? { costUsd: 0, evalCostUsd: 0, calls: 0, since: null });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

/**
 * Latence et cout par noeud d'agent. p95 en plus de la moyenne : la moyenne
 * masque les appels lents, qui sont justement ceux qui degradent l'usage.
 */
app.get("/dashboard/node-stats", async (req, res) => {
  const days = parseDays(req.query.days, 7);
  try {
    const result = await pool.query(
      `select
         coalesce(node, source) as node,
         count(*)::int as calls,
         avg(duration_ms)::float8 as avg_duration_ms,
         (percentile_cont(0.95) within group (order by duration_ms))::float8 as p95_duration_ms,
         sum(cost_usd)::float8 as cost_usd,
         sum(case when status = 'error' then 1 else 0 end)::int as error_count
       from llm_calls
       where created_at >= now() - ($1 || ' days')::interval
       group by coalesce(node, source)
       order by node`,
      [days],
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get("/health", (_req, res) => res.json({ status: "ok" }));

const port = Number(process.env.PORT) || 3001;
app.listen(port, () => {
  console.log(`Radar API sur http://localhost:${port}`);
});

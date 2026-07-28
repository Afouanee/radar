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

/**
 * Vue "dashboard" : liste des offres avec leur dernier match, plus des
 * agregats simples de latence/cout par noeud d'agent - l'observabilite
 * dont un poste IA/MLOps attend la preuve, au-dela du dashboard "usage
 * produit" deja fait au stage.
 */
app.get("/dashboard/offers", async (_req, res) => {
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
});

app.get("/dashboard/agent-stats", async (_req, res) => {
  const result = await pool.query(`
    select
      log_entry ->> 'node' as node,
      count(*) as calls,
      avg((log_entry ->> 'durationMs')::numeric) as avg_duration_ms,
      sum(case when log_entry ->> 'status' = 'error' then 1 else 0 end) as error_count
    from matches, jsonb_array_elements(agent_log) as log_entry
    group by log_entry ->> 'node'
    order by node
  `);
  res.json(result.rows);
});

app.get("/health", (_req, res) => res.json({ status: "ok" }));

const port = Number(process.env.PORT) || 3001;
app.listen(port, () => {
  console.log(`Radar API sur http://localhost:${port}`);
});

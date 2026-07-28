-- Schema versionne de Radar. Reference pour un bootstrap a froid (README) et
-- pour appliquer les evolutions via Supabase MCP / psql plutot que de
-- laisser le schema n'exister que dans la base live.
--
-- Applique sur Supabase (projet "radar", eu-west-3). RLS active sur toutes
-- les tables : acces uniquement via le role service_role, utilise par le
-- backend avec la connexion directe DATABASE_URL - aucune policy pour
-- anon/authenticated, un client Supabase JS cote navigateur ne lit rien.

create extension if not exists vector;

-- Offres d'emploi ingerees : texte brut + metadonnees extraites par LLM +
-- embedding pour la recherche vectorielle.
create table if not exists offers (
  id uuid primary key default gen_random_uuid(),
  raw_text text not null,
  title text,
  company text,
  location text,
  stack text[],
  seniority text,
  embedding vector(1024),
  status text not null default 'to_review'
    check (status in ('to_review', 'applied', 'followed_up', 'rejected', 'discarded')),
  created_at timestamptz not null default now()
);

create index if not exists offers_embedding_idx
  on offers using hnsw (embedding vector_cosine_ops);

-- Version du profil (CV structure) utilisee pour un match donne - permet de
-- tracer avec quel etat du profil un score a ete calcule.
create table if not exists profile_snapshots (
  id uuid primary key default gen_random_uuid(),
  profile_json jsonb not null,
  created_at timestamptz not null default now()
);

-- Un match = un passage du graphe LangGraph sur une offre, avec le detail
-- du score, l'accroche generee et le log par noeud.
create table if not exists matches (
  id uuid primary key default gen_random_uuid(),
  offer_id uuid not null references offers(id) on delete cascade,
  profile_snapshot_id uuid not null references profile_snapshots(id),
  requirements jsonb not null,
  score int not null check (score between 0 and 100),
  score_breakdown jsonb not null,
  pitch text,
  agent_log jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists matches_offer_id_idx on matches(offer_id);

-- Un appel LLM = une ligne, quel que soit l'endroit du code qui l'a
-- declenche. Complementaire de matches.agent_log : agent_log donne la trace
-- d'UN run (par noeud), llm_calls donne le registre de TOUS les appels
-- (y compris hors graphe : ingestion, recherche, eval) avec une seule
-- colonne created_at pour agreger cout/latence dans le temps sans UNION.
create table if not exists llm_calls (
  id uuid primary key default gen_random_uuid(),
  -- 'node' est renseigne pour les appels dans le graphe de matching
  -- (extractRequirements/scoreMatch/draftPitch) ; null pour les appels hors
  -- graphe, ou 'source' suffit a identifier l'origine.
  source text not null check (source in ('ingest', 'search', 'match', 'eval')),
  node text,
  model text not null,
  prompt_tokens int not null default 0,
  completion_tokens int not null default 0,
  -- Cout ESTIME au moment de l'appel, avec le tarif en vigueur alors (voir
  -- src/mistral/pricing.ts). numeric et non float : un appel coute des
  -- fractions de centime, pas d'erreur d'arrondi cumulee sur une somme.
  cost_usd numeric(12, 8) not null default 0,
  duration_ms int,
  status text not null default 'ok' check (status in ('ok', 'error')),
  -- Rattachement optionnel. on delete set null sur match_id : un match
  -- supprime ne doit pas effacer l'historique d'un cout deja paye.
  offer_id uuid references offers(id) on delete cascade,
  match_id uuid references matches(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists llm_calls_created_at_idx on llm_calls (created_at desc);
create index if not exists llm_calls_node_created_at_idx on llm_calls (node, created_at desc);

alter table offers enable row level security;
alter table profile_snapshots enable row level security;
alter table matches enable row level security;
alter table llm_calls enable row level security;

create policy "service_role_full_access_offers" on offers
  for all to service_role using (true) with check (true);
create policy "service_role_full_access_profile_snapshots" on profile_snapshots
  for all to service_role using (true) with check (true);
create policy "service_role_full_access_matches" on matches
  for all to service_role using (true) with check (true);
create policy "service_role_full_access_llm_calls" on llm_calls
  for all to service_role using (true) with check (true);

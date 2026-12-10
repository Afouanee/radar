# Radar — assistant de veille candidature

## Pourquoi ce projet existe

Objectif déclaré (2026-07-28) : combler les compétences qui manquent au profil
d'Afouane pour viser des postes "IA Engineer" / "Automatisation" au sens où le
marché les définit aujourd'hui, en plus du positionnement "développeur produit
qui met du LLM en prod" déjà solide (stage Café Crème).

Lacunes identifiées à date :
1. **Recherche vectorielle / embeddings** — jamais pratiqué. Le RAG du stage
   (assistant interne Café Crème) utilise PostgreSQL full-text (`ts_rank`),
   pas pgvector. C'est la brique la plus attendue sur une offre "RAG" ou
   "AI Engineer" et elle manque totalement.
2. **Orchestration d'agents structurée** — "agents IA" est dans les
   compétences du CV mais sans framework nommé. Aucun projet ne prouve
   LangChain/LangGraph/CrewAI ou du function-calling multi-étapes réel.
3. **Évaluation de LLM (eval)** — aucun projet ne mesure systématiquement la
   qualité des réponses d'un LLM (eval set, métriques, régression). Le
   dashboard Café Crème mesure l'usage produit, pas la qualité du modèle.
4. **MLOps léger** — observabilité minimale d'un système LLM en prod
   (coût, latence, taux d'échec par étape), au-delà d'un dashboard business.

Radar couvre les quatre en un seul projet **utile** (pas un TP artificiel) :
une recherche d'emploi/stage active tourne de toute façon jusqu'en septembre
2026, autant que l'outil serve pour de vrai.

## Ce que fait Radar

1. **Ingestion** — colle une offre d'emploi (texte brut ou URL) → elle est
   parsée, résumée, embeddée et stockée en base.
2. **Recherche vectorielle** — retrouve les offres déjà vues proches d'une
   nouvelle offre ou d'une requête libre ("stages IA à Paris avec du RAG").
3. **Agent de matching** (LangGraph, plusieurs étapes explicites) :
   - extrait les exigences clés de l'offre (stack, séniorité, localisation)
   - les confronte au profil (CV structuré en JSON, voir `profile.json`)
   - calcule un score de matching justifié (pas une note sortie de nulle part
     — chaque critère est tracé)
   - rédige une accroche de candidature personnalisée (2-3 phrases)
4. **Évaluation** — un jeu de 15-20 offres annotées à la main (bon/mauvais
   match, accroche bonne/mauvaise) sert de jeu de test. Un script mesure la
   précision du score de matching et fait relire les accroches par un
   second appel LLM ("LLM-as-judge") sur clarté/pertinence/absence
   d'invention. Résultat versionné à chaque changement de prompt.
5. **Dashboard minimal** — liste des offres, statut de candidature, coût
   d'API cumulé, latence par étape de l'agent (la partie "observabilité"
   qui parle aux recruteurs IA/MLOps).

## Stack (délibérément proche de ce que tu maîtrises déjà)

- **Backend** : Node.js, TypeScript, Express — comme le stage.
- **Base** : PostgreSQL + extension **pgvector** (Neon supporte pgvector
  nativement, donc zéro nouvelle infra à apprendre côté hébergement).
- **LLM & embeddings** : Mistral (`mistral-large` ou `mistral-small` pour
  l'agent, `mistral-embed` pour les vecteurs) — déjà maîtrisé en prod.
- **Orchestration d'agents** : LangGraph.js (graphe d'étapes explicite,
  observable, contrairement à un simple enchaînement de prompts).
- **Front** : Next.js + Tailwind (réutilise directement les réflexes du
  portfolio/Nooza) pour le dashboard.
- **Eval** : script TypeScript autonome, pas de framework externe — reste
  simple à expliquer en entretien.

## Ce que chaque brique doit permettre de dire en entretien

- "J'ai indexé des documents en embeddings avec pgvector et fait de la
  recherche par similarité cosinus, avec un choix de chunking réfléchi."
- "J'ai construit un agent multi-étapes avec LangGraph : chaque nœud est
  observable, testable indépendamment, et le graphe gère les erreurs par
  nœud plutôt qu'un seul gros prompt fourre-tout."
- "J'ai un jeu d'évaluation versionné qui mesure la régression quand je
  change un prompt, avec LLM-as-judge sur un sous-ensemble de critères."
- "J'ai instrumenté le coût et la latence par étape d'agent, pas juste
  côté produit."

## Statut

Étapes 0 à 6 faites au 2026-07-28, validées en conditions réelles (vraie
clé Mistral, vraie base Supabase) :

- Ingestion + embeddings pgvector, recherche par similarité cosinus
- Agent LangGraph (extraction → scoring → accroche) avec retry localisé
- Coût et latence instrumentés par appel LLM (`pricing.ts`, table
  `llm_calls`), y compris hors graphe
- Dataset d'éval à 18 offres + LLM-as-judge, résultats versionnés
- Dashboard Next.js (`web/`) : offres triées par score avec statut
  éditable, page observabilité avec coût cumulé et p95 par nœud
- `db/schema.sql` versionné (le schéma n'existait que dans la base live)

Mesuré : 18 offres ingérées, 80 appels LLM tracés, $0.0136 cumulés.
Éval à 72 % (13/18), fidélité factuelle 5,00/5.

Chantier restant, par ordre d'intérêt :

1. **Calibration du scoring sur les offres de pilotage** — `eval-05` et
   `eval-13` (profils type Enedis/SAFe) restent sous-notés. Le correctif
   « pas de stack extraite → on retire le facteur ×2 » aide mais ne suffit
   pas : le LLM note bas la séniorité quand il n'a pas de techno à comparer.
2. **Sémantique d'erreur du graphe** — `scoreMatch` et `draftPitch` n'ont
   pas de try/catch, donc une erreur y est invisible dans `agent_log`.
   Changer ça touche au comportement fail-fast assumé : à décider, pas à
   faire par réflexe.
3. Fiche projet dans le portfolio une fois la calibration stabilisée.

## Reprise sur nouveau PC (Mac, octobre 2026)

Le projet vient d'un PC Windows. Sur Mac :

1. `brew install node` (Node 22+)
2. Cloner le repo (pas encore de remote Git — récupérer depuis Google Drive ou le coffre)
3. `npm install`
4. `cp .env.example .env` — renseigner `MISTRAL_API_KEY` et `DATABASE_URL` (Supabase)
5. `psql "$DATABASE_URL" -f db/schema.sql` pour recréer les tables + extension pgvector
6. `npm run dev` (API) puis dans `web/` : `npm install && npm run dev`

## Règles de scope (pour ne pas dériver)

- Pas de scraping automatique d'offres au départ : ingestion manuelle
  (coller le texte). Le scraping est un axe d'extension, pas un
  prérequis — évite de perdre du temps sur des sélecteurs CSS fragiles.
- Pas d'authentification multi-utilisateur : c'est un outil perso.
- Le profil (`profile.json`) doit rester synchronisé à la main avec le CV
  réel — jamais de compétence inventée dedans, même si ça améliore le
  score de matching. L'intérêt du projet est de rester honnête.

## Reprise Claude Code (10/12/2026)

Règles communes : `~/projets/CLAUDE.md`. Dépôt public : n'y mettre aucune information privée.

- **Commandes** : `npm install`, `npm run dev` (API), `cd web && npm install && npm run dev` (dashboard), `npm run ingest`, `npm run search`, `npm run match`, `npm run eval`, `npm run mcp`, `npm run check`.
- **Piste** : Radar peut servir de support pour monter en compétence sur le cloud (déploiement, infra Terraform déjà présente dans `infra/`).

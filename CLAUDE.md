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

Backend fonctionnel depuis le 2026-07-28 : ingestion + embeddings pgvector,
agent LangGraph (extraction → scoring → accroche), eval set avec
LLM-as-judge, API Express avec vues d'observabilité (`/dashboard/offers`,
`/dashboard/agent-stats`). Lint + typecheck propres.

Reste à faire : brancher une vraie clé API Mistral personnelle et lancer
`npm run eval` pour valider en conditions réelles ; un dashboard visuel
Next.js/Chart.js (terrain déjà maîtrisé, pas prioritaire) peut remplacer les
endpoints JSON bruts plus tard. Voir `PLAN.md` étape 5 pour le détail.

## Règles de scope (pour ne pas dériver)

- Pas de scraping automatique d'offres au départ : ingestion manuelle
  (coller le texte). Le scraping est un axe d'extension, pas un
  prérequis — évite de perdre du temps sur des sélecteurs CSS fragiles.
- Pas d'authentification multi-utilisateur : c'est un outil perso.
- Le profil (`profile.json`) doit rester synchronisé à la main avec le CV
  réel — jamais de compétence inventée dedans, même si ça améliore le
  score de matching. L'intérêt du projet est de rester honnête.

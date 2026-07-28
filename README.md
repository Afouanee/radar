# Radar

Assistant de veille candidature : ingère une offre d'emploi, la compare à un
profil via un agent multi-étapes, et note la qualité de ses propres
réponses. Construit pour trier de vraies candidatures avant septembre 2026,
et pour couvrir trois briques absentes du reste du portfolio : recherche
vectorielle, orchestration d'agents, évaluation de LLM.

## Pourquoi

Le reste des projets IA du profil (chatbot en production, assistant RAG
interne, copilote de vente) utilise du full-text PostgreSQL et des appels
LLM enchaînés simplement — jamais d'embeddings/recherche vectorielle, jamais
de graphe d'agent explicite, jamais d'évaluation automatisée. Radar comble
ces trois manques avec un cas d'usage réel plutôt qu'un exercice isolé. Le
détail du raisonnement est dans `CLAUDE.md`.

## Architecture

```
Offre brute
    │
    ▼
┌─────────────────┐
│ extractMetadata  │  extraction structurée (function calling Mistral)
└────────┬─────────┘
         │
         ├──► embedding (mistral-embed) ──► pgvector (recherche par similarité)
         │
         ▼
┌─────────────────────────── agent LangGraph ───────────────────────────┐
│  extractRequirements → scoreMatch → [score ≥ seuil ?] → draftPitch     │
│       (retry 1x)      (breakdown        │ non → fin                   │
│                       par critère)      │ oui                         │
│                                          ▼                             │
│                                     accroche personnalisée             │
└─────────────────────────────────────────────────────────────────────┘
         │
         ▼
   Postgres (offers, matches, profile_snapshots)
         │
         ▼
   eval/run.ts : dataset annoté + LLM-as-judge → score de régression
```

## Stack

TypeScript, Express, PostgreSQL + pgvector (Supabase), LangGraph.js,
Mistral (`mistral-embed` + `mistral-small`), Zod.

## Démarrage

```bash
npm install
cp .env.example .env   # remplir MISTRAL_API_KEY (clé personnelle) et DATABASE_URL

npm run dev             # API sur :3001
npm run ingest -- --text "texte de l'offre..."
npm run search -- "stage IA RAG Paris"
npm run match -- <offer-id>
npm run eval             # fait tourner l'agent sur le dataset annoté
```

## Ce que le code montre

- **Recherche vectorielle** (`src/offers/search.ts`) : embedding de requête,
  distance cosinus pgvector, index HNSW.
- **Agent multi-étapes observable** (`src/agent/`) : état typé partagé
  entre nœuds (`state.ts`), un fichier par nœud, retry localisé sur
  l'extraction, aiguillage conditionnel pour éviter un appel LLM inutile.
- **Anti-hallucination** : le prompt de rédaction d'accroche interdit
  explicitement d'inventer un fait absent du profil (`draftPitch.ts`).
- **Évaluation versionnée** (`src/eval/`) : dataset annoté à la main,
  comparaison à une fourchette attendue (pas une valeur exacte — un LLM
  n'est pas déterministe), LLM-as-judge sur la fidélité factuelle,
  résultats horodatés pour comparer avant/après un changement de prompt.
- **Traçabilité** : chaque match est lié à un `profile_snapshot` versionné
  et à un `agent_log` détaillé par nœud (durée, statut, retry).

## Limites connues

- Ingestion manuelle (coller le texte), pas de scraping automatique.
- LLM-as-judge partage les biais du modèle qu'il évalue — le dataset annoté
  à la main reste la référence, jamais l'eval automatique seule.
- Outil personnel, pas d'authentification multi-utilisateur.

# Plan d'implémentation — Radar

Chaque étape est autonome et testable seule. L'ordre est pensé pour apprendre
une brique à la fois plutôt que tout construire en parallèle.

## Étape 0 — Setup

- [x] `npm init`, TypeScript, Express, structure `src/{db,embeddings,agent,eval,web}`
- [x] Neon : nouvelle base Postgres, activer l'extension `vector`
      (`CREATE EXTENSION IF NOT EXISTS vector;`)
- [x] `.env` : `MISTRAL_API_KEY`, `DATABASE_URL`
- [x] Table `offers` : id, raw_text, title, company, location, stack (text[]),
      seniority, embedding (vector(1024) — dimension de mistral-embed),
      created_at
- [x] Table `profile_snapshot` : version du profil utilisé pour chaque
      matching (traçabilité — si tu changes ton CV, tu sais quel score a été
      calculé avec quelle version)

## Étape 1 — Ingestion + embeddings (brique manquante n°1)

- [x] Endpoint `POST /offers` : reçoit un texte brut d'offre
- [x] Appel `mistral-embed` sur le texte complet (comprendre les limites de
      contexte, décider si on embed l'offre entière ou un résumé)
- [x] Stockage en base avec l'embedding
- [x] Endpoint `GET /offers/search?q=...` : embed la requête, recherche par
      similarité cosinus (`<=>` en pgvector), retourne le top-5
- [x] Vérifier concrètement que la recherche a du sens (requêtes tests :
      "stage RAG Paris" doit remonter les offres IA avant les offres
      infra pure)

**Ce que ça apprend** : chunking (même simple), distance cosinus vs
euclidienne, index HNSW/IVFFlat pgvector et leur impact sur la latence à
petite échelle (pas la peine de sur-optimiser à 20 offres, mais comprendre
pourquoi ça compte à 100k).

## Étape 2 — Profil structuré

- [x] `profile.json` : CV structuré (stack, expériences avec dates, projets,
      certifications) — recopié à la main depuis le vrai CV, jamais enrichi
      artificiellement
- [x] Synchronisation avec `CV_MOUHAMAD_ATS_FR.pdf` du portfolio : reste
      manuelle et documentée dans `profile.json` (`_meta.syncRule`), pas de
      script de vérification — inutile tant que le CV bouge peu

## Étape 3 — Agent de matching (brique manquante n°2)

Graphe LangGraph, un nœud par étape, chaque nœud loggé (entrée/sortie/durée) :

1. `extractRequirements` — LLM extrait stack/séniorité/lieu/type de contrat
   depuis le texte brut de l'offre, en JSON structuré (function calling)
2. `scoreMatch` — compare `requirements` extraits à `profile.json`, calcule
   un score 0-100 **avec justification par critère** (pas une note opaque :
   `{ stack: 80, seniority: 100, location: 60, reasoning: "..." }`)
3. `draftPitch` — si score > seuil, rédige une accroche de 2-3 phrases
   personnalisée à l'offre, en s'appuyant uniquement sur des faits présents
   dans `profile.json` (contrainte explicite dans le prompt : pas
   d'invention, mêmes garde-fous anti-hallucination que le RAG du stage)
4. Gestion d'erreur par nœud : si `extractRequirements` échoue (JSON
   malformé), retry une fois puis fallback sur une extraction plus simple —
   ne pas laisser tout le graphe planter pour un nœud

**Ce que ça apprend** : différence entre un enchaînement de prompts et un
vrai graphe d'état (state machine), gestion d'erreur localisée, function
calling structuré, conception de prompts contraints (anti-hallucination).

## Étape 4 — Évaluation (brique manquante n°3)

- [x] `eval/dataset.json` : 18 offres annotées à la main. Écrites d'après des
      formats d'annonces réels plutôt que collées telles quelles — à
      remplacer par de vraies offres reçues au fil de la recherche, ce qui
      rendra l'éval plus représentative. Annotations : `expectedScore` approximatif,
      `expectedGoodMatch` (bool), note qualitative sur ce qu'une bonne
      accroche devrait mentionner
- [x] `eval/run.ts` : fait tourner l'agent sur tout le dataset, compare
      `scoreMatch` obtenu à `expectedScore` (tolérance ±15 points),
      calcule une métrique globale (ex: % d'offres où le score est dans la
      fourchette attendue)
- [x] LLM-as-judge : un second appel Mistral note l'accroche générée sur
      3 critères (mentionne des faits réels / ton adapté / pas de
      généralité creuse), score 1-5 par critère
- [x] `eval/results/` : un fichier horodaté par run, pour comparer avant/après
      un changement de prompt (régression testing manuel mais versionné)

**Ce que ça apprend** : construire un eval set n'est pas sorcier mais demande
de la rigueur, LLM-as-judge et ses limites (biais du juge), suivi de
régression sur des systèmes non déterministes.

## Étape 5 — Dashboard + observabilité (brique manquante n°4)

- [x] Page Next.js : liste des offres avec score, statut candidature
      (à traiter / postulé / relancé / refusé), tri par score
- [x] Log structuré par appel agent : nœud, durée, tokens, coût estimé
      (prix Mistral par token, calcul simple)
- [x] Petit graphique (Chart.js, déjà maîtrisé) : coût cumulé, latence
      moyenne par nœud sur les 7 derniers jours

**Ce que ça apprend** : rien de nouveau techniquement (tu maîtrises déjà
Next.js/Chart.js), mais ça complète l'histoire "observabilité d'un système
LLM en prod", pas juste "j'ai un dashboard produit".

## Étape 6 — Documentation du projet lui-même

- [ ] README public (portfolio-ready) : explique l'architecture, inclut un
      diagramme du graphe LangGraph, montre un exemple d'eval run
- [ ] Fiche projet dans `afouanee-portfolio/src/data/projects.ts` une fois
      qu'il y a quelque chose de réel à montrer (pas avant — un projet vide
      dans le portfolio serait contre-productif)

## Ce qu'on ne fait PAS (hors scope volontaire)

- Scraping automatique de sites d'offres (LinkedIn, Indeed) — fragile,
  souvent contraire aux CGU, et ça n'apprend rien des 4 lacunes ciblées
- Fine-tuning de modèle — hors scope de ce projet, lacune distincte
- Authentification / multi-utilisateur — outil perso, pas un produit

import { Annotation } from "@langchain/langgraph";
import type { OfferMetadata } from "../offers/extractMetadata.js";

/** Une entree de log par noeud traverse : utilisee pour l'observabilite (etape 5). */
export type AgentLogEntry = {
  node: string;
  startedAt: string;
  durationMs: number;
  status: "ok" | "error" | "retried";
  detail?: string;
  /**
   * Consommation LLM du noeud. Optionnels : un noeud qui n'appelle pas le
   * LLM n'en a pas, et les entrees deja stockees en base restent valides
   * sans backfill.
   */
  promptTokens?: number;
  completionTokens?: number;
  costUsd?: number;
};

export type ScoreBreakdown = {
  stack: number;
  seniority: number;
  location: number;
  reasoning: string;
};

/**
 * Etat partage entre les noeuds du graphe. Chaque noeud lit ce dont il a
 * besoin et retourne uniquement les cles qu'il modifie (LangGraph merge
 * automatiquement) - pas de mutation globale opaque.
 */
export const MatchStateAnnotation = Annotation.Root({
  rawOfferText: Annotation<string>,
  profile: Annotation<Record<string, unknown>>,
  requirements: Annotation<OfferMetadata | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  score: Annotation<number | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  scoreBreakdown: Annotation<ScoreBreakdown | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  pitch: Annotation<string | null>({
    reducer: (_prev, next) => next,
    default: () => null,
  }),
  log: Annotation<AgentLogEntry[]>({
    reducer: (prev, next) => [...prev, ...next],
    default: () => [],
  }),
});

export type MatchState = typeof MatchStateAnnotation.State;

/** Seuil au-dela duquel on prend la peine de rediger une accroche. */
export const PITCH_THRESHOLD = 55;

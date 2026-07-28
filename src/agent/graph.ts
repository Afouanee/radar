import { StateGraph, END, START } from "@langchain/langgraph";
import { MatchStateAnnotation, PITCH_THRESHOLD, type MatchState } from "./state.js";
import { extractRequirementsNode } from "./nodes/extractRequirements.js";
import { scoreMatchNode } from "./nodes/scoreMatch.js";
import { draftPitchNode } from "./nodes/draftPitch.js";

/**
 * Graphe d'agent : extractRequirements -> scoreMatch -> (draftPitch | fin).
 *
 * C'est une state machine explicite, pas un enchainement lineaire de
 * prompts : chaque noeud a une entree/sortie typee (MatchState), est
 * testable isolement (voir eval/), et l'aiguillage apres scoreMatch est une
 * decision de code (pas une decision du LLM) - un score bas ne declenche
 * jamais d'appel LLM inutile pour la redaction de l'accroche.
 */
function afterScore(state: MatchState): "draftPitch" | typeof END {
  return (state.score ?? 0) >= PITCH_THRESHOLD ? "draftPitch" : END;
}

export function buildMatchGraph() {
  const graph = new StateGraph(MatchStateAnnotation)
    .addNode("extractRequirements", extractRequirementsNode)
    .addNode("scoreMatch", scoreMatchNode)
    .addNode("draftPitch", draftPitchNode)
    .addEdge(START, "extractRequirements")
    .addEdge("extractRequirements", "scoreMatch")
    .addConditionalEdges("scoreMatch", afterScore, {
      draftPitch: "draftPitch",
      [END]: END,
    })
    .addEdge("draftPitch", END);

  return graph.compile();
}

export type { MatchState };

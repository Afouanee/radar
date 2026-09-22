import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { searchOffers } from "../offers/search.js";
import { ingestOffer } from "../offers/ingest.js";
import { runMatch } from "../agent/runMatch.js";

/**
 * Serveur MCP minimal pour Radar : expose 3 tools qui reutilisent les
 * fonctions deja construites et testees (search.ts, ingest.ts, runMatch.ts).
 * Rien n'est reimplemente - le serveur MCP est juste une autre porte
 * d'entree vers le meme code que la CLI (src/scripts/*.ts) utilise deja.
 *
 * Transport stdio : le client (Claude Code) lance ce process et communique
 * par stdin/stdout, pas de port HTTP a exposer en local.
 */
const server = new McpServer({
  name: "radar",
  version: "0.1.0",
});

server.registerTool(
  "search_offers",
  {
    title: "Recherche d'offres par similarite",
    description:
      "Recherche des offres d'emploi deja ingerees par similarite vectorielle " +
      "(embeddings, distance cosinus). La requete est un texte libre decrivant " +
      "le type de poste recherche.",
    inputSchema: {
      query: z.string().describe("Description libre du poste recherche"),
      limit: z.number().int().min(1).max(20).default(5).describe("Nombre de resultats"),
    },
  },
  async ({ query, limit }) => {
    const results = await searchOffers(query, limit);
    return {
      content: [{ type: "text", text: JSON.stringify(results, null, 2) }],
    };
  },
);

server.registerTool(
  "ingest_offer",
  {
    title: "Ingerer une nouvelle offre",
    description:
      "Ajoute une offre d'emploi a la base : extrait les metadonnees " +
      "structurees (titre, entreprise, stack, seniority) via LLM, calcule " +
      "l'embedding du texte complet, et stocke le tout pour recherche future.",
    inputSchema: {
      rawText: z.string().describe("Texte brut complet de l'offre d'emploi"),
    },
  },
  async ({ rawText }) => {
    const offer = await ingestOffer(rawText);
    return {
      content: [{ type: "text", text: JSON.stringify(offer, null, 2) }],
    };
  },
);

server.registerTool(
  "score_offer",
  {
    title: "Scorer une offre contre le profil",
    description:
      "Lance le graphe d'agent complet (extraction -> scoring -> accroche) " +
      "sur une offre deja ingeree, et compare au profil courant. Retourne " +
      "le score global, le detail par critere, le raisonnement, et " +
      "l'accroche de candidature si le score depasse le seuil.",
    inputSchema: {
      offerId: z.string().uuid().describe("Identifiant de l'offre a scorer (deja ingeree)"),
    },
  },
  async ({ offerId }) => {
    const result = await runMatch(offerId);
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(
            {
              matchId: result.matchId,
              score: result.score,
              scoreBreakdown: result.scoreBreakdown,
              pitch: result.pitch,
            },
            null,
            2,
          ),
        },
      ],
    };
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);

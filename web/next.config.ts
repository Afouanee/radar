import type { NextConfig } from "next";

/**
 * Le dashboard appelle l'API Express (port 3001) via /api/*, proxifie par
 * Next. Le navigateur ne parle donc qu'a l'origine :3000 : pas de requete
 * cross-origin, donc aucun middleware CORS a ajouter cote backend pour un
 * outil qui tourne en local.
 */
const API_ORIGIN = process.env.RADAR_API_ORIGIN ?? "http://localhost:3001";

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_ORIGIN}/:path*` }];
  },
};

export default nextConfig;

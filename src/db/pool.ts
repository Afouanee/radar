import { Pool } from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL manquant - copier .env.example vers .env et le remplir");
}

export const pool = new Pool({ connectionString });

import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { drizzle as drizzlePostgres } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "../env.js";
import { migrationSql } from "./migrate.js";
import * as schema from "./schema.js";

export type Database = ReturnType<typeof drizzlePglite<typeof schema>> | ReturnType<typeof drizzlePostgres<typeof schema>>;

let dbPromise: Promise<Database> | undefined;
let pglite: PGlite | undefined;
let sqlClient: ReturnType<typeof postgres> | undefined;

async function runSql(sqlText: string): Promise<void> {
  if (pglite) {
    await pglite.exec(sqlText);
    return;
  }
  if (sqlClient) {
    await sqlClient.unsafe(sqlText);
  }
}

export async function getDb(): Promise<Database> {
  if (!dbPromise) {
    dbPromise = (async () => {
      if (env.databaseUrl) {
        sqlClient = postgres(env.databaseUrl, { max: 5, ssl: "require" });
        try {
          await sqlClient.unsafe(`CREATE EXTENSION IF NOT EXISTS pgcrypto;`);
        } catch {
          // Neon already provides gen_random_uuid().
        }
        await sqlClient.unsafe(migrationSql);
        return drizzlePostgres(sqlClient, { schema });
      }

      const dataDir = resolve(process.cwd(), "../../.data/pglite");
      mkdirSync(dataDir, { recursive: true });
      pglite = new PGlite(dataDir);
      try {
        await pglite.exec(`CREATE EXTENSION IF NOT EXISTS pgcrypto;`);
      } catch {
        // PGlite includes gen_random_uuid without pgcrypto.
      }
      await pglite.exec(migrationSql);
      return drizzlePglite(pglite, { schema });
    })();
  }
  return dbPromise;
}

export async function closeDb(): Promise<void> {
  if (sqlClient) await sqlClient.end();
  if (pglite) await pglite.close();
}

export { runSql };

import fs from "node:fs";
import path from "node:path";

export type Db = {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
  exec(sql: string): Promise<void>;
};

type GlobalWithDb = typeof globalThis & { __pklDb?: Promise<Db> };

const g = globalThis as GlobalWithDb;

async function createDb(): Promise<Db> {
  const url = process.env.DATABASE_URL;

  if (url) {
    const { Pool } = await import("pg");
    const pool = new Pool({ connectionString: url });
    return {
      async query<T>(sql: string, params: unknown[] = []) {
        try {
          const res = await pool.query(sql, params as never[]);
          return res.rows as T[];
        } catch (err) {
          console.error("[sql]", sql, JSON.stringify(params));
          throw err;
        }
      },
      async exec(sql: string) {
        await pool.query(sql);
      },
    };
  }

  // Mode pengembangan tanpa server PostgreSQL: PGlite (PostgreSQL di dalam proses).
  const { PGlite } = await import("@electric-sql/pglite");
  const dataDir = path.join(process.cwd(), ".data", "pglite");
  fs.mkdirSync(dataDir, { recursive: true });
  const client = new PGlite(dataDir);
  await client.waitReady;

  return {
    async query<T>(sql: string, params: unknown[] = []) {
      try {
        const res = await client.query<T>(sql, params as never[]);
        return res.rows;
      } catch (err) {
        console.error("[sql]", sql, JSON.stringify(params));
        throw err;
      }
    },
    async exec(sql: string) {
      await client.exec(sql);
    },
  };
}

export function getDb(): Promise<Db> {
  if (!g.__pklDb) {
    g.__pklDb = (async () => {
      const db = await createDb();
      const { ensureSchema } = await import("./migrate");
      await ensureSchema(db);
      return db;
    })().catch((err) => {
      g.__pklDb = undefined;
      throw err;
    });
  }
  return g.__pklDb;
}

export function uuid(): string {
  return crypto.randomUUID();
}

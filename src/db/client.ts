import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { sql, type SQL } from "drizzle-orm";
import { Pool, type PoolClient } from "pg";
import * as schema from "./schema";

export type Db = NodePgDatabase<typeof schema>;

export type TenantContext = {
  websiteId?: string;
  userId?: string;
  publicRead?: boolean;
  platform?: boolean;
};

let pool: Pool | null = null;

function connectionString() {
  const value = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!value) {
    throw new Error("DATABASE_URL is not set. Add a Neon Postgres connection string.");
  }
  return value;
}

function sslFor(url: string) {
  if (/localhost|127\.0\.0\.1/.test(url)) return undefined;
  return { rejectUnauthorized: false as const };
}

export function getPool() {
  if (!pool) {
    const url = connectionString();
    pool = new Pool({ connectionString: url, max: 10, ssl: sslFor(url) });
    pool.on("connect", (client) => {
      client.query("set search_path to public").catch(() => undefined);
    });
  }
  return pool;
}

export async function closeDb() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

async function applySettings(client: PoolClient, ctx: TenantContext, maintenance: boolean) {
  await client.query("select set_config('app.website_id', $1, true)", [ctx.websiteId ?? ""]);
  await client.query("select set_config('app.user_id', $1, true)", [ctx.userId ?? ""]);
  await client.query("select set_config('app.public_read', $1, true)", [ctx.publicRead ? "on" : "off"]);
  await client.query("select set_config('app.platform', $1, true)", [ctx.platform ? "on" : "off"]);
  await client.query("select set_config('app.maintenance', $1, true)", [maintenance ? "on" : "off"]);
}

async function inTransaction<T>(
  ctx: TenantContext,
  maintenance: boolean,
  fn: (db: Db) => Promise<T>,
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("set search_path to public");
    await client.query("begin");
    if (!maintenance) {
      await client.query("set local role meridian_app");
      const who = await client.query<{ current_user: string }>("select current_user");
      if (who.rows[0]?.current_user !== "meridian_app") {
        throw new Error("Tenant role meridian_app was not applied. Run npm run db:setup.");
      }
    }
    await applySettings(client, ctx, maintenance);
    const db = drizzle(client, { schema });
    const result = await fn(db);
    await client.query("commit");
    return result;
  } catch (error) {
    try {
      await client.query("rollback");
    } catch {
      /* connection already closed */
    }
    throw error;
  } finally {
    client.release();
  }
}

/** Runtime queries. Always drops privileges to meridian_app so Postgres RLS applies. */
export function withContext<T>(ctx: TenantContext, fn: (db: Db) => Promise<T>) {
  return inTransaction(ctx, false, fn);
}

/**
 * Migration and seed only. Refuses to run inside a Next.js request.
 * The owner role bypasses RLS; request handlers must use withContext.
 */
export function withOwner<T>(ctx: TenantContext, fn: (db: Db) => Promise<T>) {
  if (process.env.NEXT_RUNTIME) {
    throw new Error("Owner database access is blocked during requests.");
  }
  return inTransaction(ctx, true, fn);
}

export async function rowsOf<T>(db: Db, query: SQL): Promise<T[]> {
  const result = await db.execute(query);
  if (Array.isArray(result)) return result as T[];
  if (result && typeof result === "object" && "rows" in result) {
    return (result as { rows: T[] }).rows;
  }
  return [];
}

export async function ping() {
  const client = await getPool().connect();
  try {
    await client.query("select 1");
  } finally {
    client.release();
  }
}

export { schema, sql };

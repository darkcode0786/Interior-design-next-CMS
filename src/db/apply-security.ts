import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { config as loadEnv } from "dotenv";
import { Pool } from "pg";

loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

async function main() {
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set.");
  const pool = new Pool({
    connectionString: url,
    ssl: /localhost|127\.0\.0\.1/.test(url) ? undefined : { rejectUnauthorized: false },
  });
  const sql = readFileSync(resolve(process.cwd(), "db/security.sql"), "utf8");
  await pool.query(sql);
  await pool.end();
  console.log("Security policies, triggers, and meridian_app role are in place.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

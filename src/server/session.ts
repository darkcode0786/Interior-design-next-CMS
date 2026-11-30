import { cache } from "react";
import { sql } from "drizzle-orm";
import { rowsOf, withContext } from "@/db/client";
import { SESSION_COOKIE, sha256 } from "./http";
import { cookies } from "next/headers";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  isPlatformAdmin: boolean;
};

type SessionRow = {
  id: string;
  email: string;
  name: string;
  is_platform_admin: boolean;
};

export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await withContext({}, async (db) => rowsOf<SessionRow>(
    db,
    sql`select id, email, name, is_platform_admin from current_session(${sha256(token)})`,
  ));
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    isPlatformAdmin: row.is_platform_admin,
  };
});

import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { env } from "../env";
import * as schema from "./schema";

function connect() {
  if (env.DATABASE_URL.startsWith("file:")) {
    mkdirSync(dirname(env.DATABASE_URL.slice("file:".length)), { recursive: true });
  }
  const client = createClient({ url: env.DATABASE_URL, authToken: env.DATABASE_AUTH_TOKEN });
  return drizzle(client, { schema, casing: "snake_case" });
}

/** Kept on globalThis so hot reloads in development reuse one connection. */
const store = globalThis as { kindredDb?: ReturnType<typeof connect> };
store.kindredDb ??= connect();
export const db = store.kindredDb;
export * from "./schema";

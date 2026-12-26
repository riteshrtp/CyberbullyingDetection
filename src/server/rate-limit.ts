import { lt, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db, rateLimits } from "./db";
import { env } from "./env";

/** Counts one attempt and says whether it is within the limit. */
export async function withinLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const now = Date.now();
  const resetAt = now + windowSeconds * 1000;
  if (Math.random() < 0.01) await db.delete(rateLimits).where(lt(rateLimits.resetAt, now));
  const [row] = await db
    .insert(rateLimits)
    .values({ key, count: 1, resetAt })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${rateLimits.resetAt} <= ${now} then 1 else ${rateLimits.count} + 1 end`,
        resetAt: sql`case when ${rateLimits.resetAt} <= ${now} then ${resetAt} else ${rateLimits.resetAt} end`,
      },
    })
    .returning();
  return (row?.count ?? 1) <= limit;
}

/** Without a trusted proxy the address can be forged, so everyone shares one bucket. */
export async function clientAddress(): Promise<string | null> {
  if (!env.TRUST_PROXY) return null;
  return (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim() ?? null;
}

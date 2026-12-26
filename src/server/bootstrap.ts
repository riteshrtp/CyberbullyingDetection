import { count, eq } from "drizzle-orm";
import { migrate } from "drizzle-orm/libsql/migrator";
import { DEFAULT_LEXICON } from "../moderation/lexicon";
import { db, lexicon, users } from "./db";
import { env } from "./env";
import { hashPassword } from "./password";

/** Runs once when the server starts: applies migrations and creates what a new install needs. */
export async function bootstrap() {
  if (env.DATABASE_URL.startsWith("file:")) await db.run("PRAGMA journal_mode = WAL");
  await migrate(db, { migrationsFolder: "drizzle" });

  const [words] = await db.select({ n: count() }).from(lexicon);
  if (!words?.n) await db.insert(lexicon).values(DEFAULT_LEXICON).onConflictDoNothing();

  if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD) {
    const admin = await db.query.users.findFirst({ where: eq(users.role, "admin") });
    if (!admin) {
      if (env.ADMIN_PASSWORD.length < 10) throw new Error("ADMIN_PASSWORD must be at least 10 characters");
      await db.insert(users).values({
        username: "admin",
        email: env.ADMIN_EMAIL.toLowerCase(),
        displayName: "Administrator",
        passwordHash: await hashPassword(env.ADMIN_PASSWORD),
        role: "admin",
      });
      console.log(`Created administrator ${env.ADMIN_EMAIL}`);
    }
  }
}

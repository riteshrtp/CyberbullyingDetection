import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { db, passwordResets, sessions, type User, users } from "./db";
import { env } from "./env";
import { hashPassword, verifyPassword } from "./password";

const COOKIE = "kindred_session";
const SESSION_DAYS = 30;
const RESET_MINUTES = 30;

export type Viewer = Omit<User, "passwordHash">;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");
const withoutHash = ({ passwordHash: _, ...viewer }: User): Viewer => viewer;

export async function startSession(userId: string) {
  const token = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
  await db.insert(sessions).values({ tokenHash: hashToken(token), userId, expiresAt });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    // Judged by the public address, so a local production build still works over http.
    secure: env.APP_URL.startsWith("https:"),
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  jar.delete(COOKIE);
}

export const endAllSessions = (userId: string) => db.delete(sessions).where(eq(sessions.userId, userId));

/** The signed-in person, or null. Looked up once per request. */
export const getViewer = cache(async (): Promise<Viewer | null> => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [row] = await db
    .select({ user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())));
  return row && !row.user.suspendedAt ? withoutHash(row.user) : null;
});

export async function requireViewer(): Promise<Viewer> {
  return (await getViewer()) ?? redirect("/login");
}

export const isModerator = (viewer: Pick<Viewer, "role">) => viewer.role !== "member";

/** People without the role get a plain "not found", which gives nothing away. */
export async function requireModerator(): Promise<Viewer> {
  const viewer = await requireViewer();
  return isModerator(viewer) ? viewer : notFound();
}

export async function requireAdmin(): Promise<Viewer> {
  const viewer = await requireViewer();
  return viewer.role === "admin" ? viewer : notFound();
}

/** Compared against when no account matches, so response time does not reveal who has one. */
let decoy: Promise<string> | undefined;

export async function checkCredentials(login: string, password: string): Promise<User | null> {
  const name = login.trim().toLowerCase();
  const user = await db.query.users.findFirst({ where: eq(name.includes("@") ? users.email : users.username, name) });
  decoy ??= hashPassword("decoy");
  const matches = await verifyPassword(password, user?.passwordHash ?? (await decoy));
  return user && matches ? user : null;
}

export async function createReset(email: string): Promise<{ user: User; token: string } | null> {
  const user = await db.query.users.findFirst({ where: eq(users.email, email.trim().toLowerCase()) });
  if (!user || user.suspendedAt) return null;
  const token = newToken();
  await db.batch([
    db.delete(passwordResets).where(eq(passwordResets.userId, user.id)),
    db.insert(passwordResets).values({
      tokenHash: hashToken(token),
      userId: user.id,
      expiresAt: new Date(Date.now() + RESET_MINUTES * 60_000),
    }),
  ]);
  return { user, token };
}

/** Uses up the token, sets the password and signs the account out everywhere. */
export async function resetPassword(token: string, password: string): Promise<boolean> {
  const [reset] = await db
    .delete(passwordResets)
    .where(and(eq(passwordResets.tokenHash, hashToken(token)), gt(passwordResets.expiresAt, new Date())))
    .returning();
  if (!reset) return false;
  await db
    .update(users)
    .set({ passwordHash: await hashPassword(password) })
    .where(eq(users.id, reset.userId));
  await endAllSessions(reset.userId);
  return true;
}

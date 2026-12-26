import { and, count, desc, eq, inArray, isNull, or } from "drizzle-orm";
import { db, notifications, users } from "./db";
import { notBlocked } from "./visibility";

type NewNotification = typeof notifications.$inferInsert;

export async function notify(items: NewNotification | NewNotification[]) {
  // Nobody needs telling about something they did themselves.
  const list = [items].flat().filter((item) => item.userId !== item.actorId);
  if (list.length) await db.insert(notifications).values(list);
}

/** Notifies people @mentioned in a post, among those who are allowed to see it. */
export async function notifyMentions(
  actorId: string,
  body: string,
  postId: string,
  canSee: (id: string) => Promise<boolean>,
) {
  const names = [
    ...new Set([...body.matchAll(/(?<![\w@])@([a-z0-9_]{3,24})/gi)].map((m) => (m[1] ?? "").toLowerCase())),
  ];
  if (!names.length) return;
  const people = await db
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.username, names.slice(0, 10)));
  for (const { id } of people) {
    if (await canSee(id)) await notify({ userId: id, actorId, type: "mention", postId });
  }
}

const mine = (viewerId: string) =>
  and(
    eq(notifications.userId, viewerId),
    or(isNull(notifications.actorId), notBlocked(viewerId, notifications.actorId)),
  );

export async function unreadCount(viewerId: string) {
  const [row] = await db
    .select({ n: count() })
    .from(notifications)
    .where(and(mine(viewerId), isNull(notifications.readAt)));
  return row?.n ?? 0;
}

export function listNotifications(viewerId: string) {
  return db
    .select({
      id: notifications.id,
      type: notifications.type,
      postId: notifications.postId,
      readAt: notifications.readAt,
      createdAt: notifications.createdAt,
      actor: { username: users.username, displayName: users.displayName, avatarId: users.avatarId },
    })
    .from(notifications)
    .leftJoin(users, eq(users.id, notifications.actorId))
    .where(mine(viewerId))
    .orderBy(desc(notifications.createdAt))
    .limit(60);
}

export const markAllRead = (viewerId: string) =>
  db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, viewerId), isNull(notifications.readAt)));

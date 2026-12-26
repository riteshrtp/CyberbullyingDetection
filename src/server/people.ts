import { and, desc, eq, isNull, like, ne, or, sql } from "drizzle-orm";
import { blocks, type Circle, db, friendRequests, friendships, users } from "./db";
import { UserError } from "./errors";
import { notify } from "./notify";
import { notBlocked } from "./visibility";

export const personColumns = {
  id: users.id,
  username: users.username,
  displayName: users.displayName,
  avatarId: users.avatarId,
};
export type Person = { id: string; username: string; displayName: string; avatarId: string | null };

export type Relationship = "self" | "none" | "friends" | "sent" | "received" | "blocked";

const reachable = (viewerId: string) => and(isNull(users.suspendedAt), notBlocked(viewerId, users.id));

export async function getRelationship(
  viewerId: string,
  otherId: string,
): Promise<{ kind: Relationship; circle?: Circle }> {
  if (viewerId === otherId) return { kind: "self" };
  const [block, friend, requests] = await Promise.all([
    db.query.blocks.findFirst({ where: and(eq(blocks.blockerId, viewerId), eq(blocks.blockedId, otherId)) }),
    db.query.friendships.findFirst({ where: and(eq(friendships.userId, viewerId), eq(friendships.friendId, otherId)) }),
    db.query.friendRequests.findMany({
      where: or(
        and(eq(friendRequests.fromId, viewerId), eq(friendRequests.toId, otherId)),
        and(eq(friendRequests.fromId, otherId), eq(friendRequests.toId, viewerId)),
      ),
    }),
  ]);
  if (block) return { kind: "blocked" };
  if (friend) return { kind: "friends", circle: friend.circle };
  if (requests.some((r) => r.toId === viewerId)) return { kind: "received" };
  return { kind: requests.length ? "sent" : "none" };
}

/** Finds a profile. People who blocked the viewer simply do not exist for them. */
export async function findProfile(viewerId: string, username: string) {
  const user = await db.query.users.findFirst({
    columns: { passwordHash: false, email: false },
    where: and(eq(users.username, username.toLowerCase()), isNull(users.suspendedAt)),
  });
  if (!user) return null;
  const blockedMe = await db.query.blocks.findFirst({
    where: and(eq(blocks.blockerId, user.id), eq(blocks.blockedId, viewerId)),
  });
  return blockedMe ? null : user;
}

async function requireReachable(viewerId: string, otherId: string) {
  const [person] = await db
    .select(personColumns)
    .from(users)
    .where(and(eq(users.id, otherId), reachable(viewerId)));
  if (!person || viewerId === otherId) throw new UserError("That person is not available.");
  return person;
}

export function listFriends(userId: string, viewerId = userId) {
  return db
    .select({ ...personColumns, circle: friendships.circle })
    .from(friendships)
    .innerJoin(users, eq(users.id, friendships.friendId))
    .where(and(eq(friendships.userId, userId), reachable(viewerId)))
    .orderBy(users.displayName);
}

export function listRequests(viewerId: string, direction: "received" | "sent") {
  const [mine, theirs] =
    direction === "received"
      ? [friendRequests.toId, friendRequests.fromId]
      : [friendRequests.fromId, friendRequests.toId];
  return db
    .select(personColumns)
    .from(friendRequests)
    .innerJoin(users, eq(users.id, theirs))
    .where(and(eq(mine, viewerId), reachable(viewerId)))
    .orderBy(desc(friendRequests.createdAt));
}

export function listBlocked(viewerId: string) {
  return db
    .select(personColumns)
    .from(blocks)
    .innerJoin(users, eq(users.id, blocks.blockedId))
    .where(eq(blocks.blockerId, viewerId))
    .orderBy(users.displayName);
}

const notConnected = (viewerId: string) => sql`not exists (
  select 1 from ${friendships} f where f.user_id = ${viewerId} and f.friend_id = ${users.id}
) and not exists (
  select 1 from ${friendRequests} r
  where (r.from_id = ${viewerId} and r.to_id = ${users.id}) or (r.from_id = ${users.id} and r.to_id = ${viewerId})
)`;

const mutualFriends = (viewerId: string) => sql<number>`(
  select count(*) from ${friendships} f1 join ${friendships} f2 on f1.friend_id = f2.friend_id
  where f1.user_id = ${viewerId} and f2.user_id = ${users.id}
)`;

export function searchPeople(viewerId: string, query: string) {
  const term = `%${query
    .trim()
    .replace(/^@/, "")
    .replace(/[%_\\]/g, "\\$&")}%`;
  return db
    .select({ ...personColumns, mutual: mutualFriends(viewerId) })
    .from(users)
    .where(
      and(
        ne(users.id, viewerId),
        reachable(viewerId),
        or(sql`${users.displayName} like ${term} escape '\\'`, sql`${users.username} like ${term} escape '\\'`),
      ),
    )
    .orderBy(desc(mutualFriends(viewerId)), users.displayName)
    .limit(30);
}

export function suggestPeople(viewerId: string, limit = 5) {
  return db
    .select({ ...personColumns, mutual: mutualFriends(viewerId) })
    .from(users)
    .where(and(ne(users.id, viewerId), reachable(viewerId), notConnected(viewerId)))
    .orderBy(desc(mutualFriends(viewerId)), desc(users.createdAt))
    .limit(limit);
}

const requestBetween = (from: string, to: string) => and(eq(friendRequests.fromId, from), eq(friendRequests.toId, to));

export async function sendRequest(viewerId: string, otherId: string, circle: Circle = "friends") {
  await requireReachable(viewerId, otherId);
  const { kind } = await getRelationship(viewerId, otherId);
  if (kind === "received") return acceptRequest(viewerId, otherId, circle);
  if (kind !== "none") return;
  await db.insert(friendRequests).values({ fromId: viewerId, toId: otherId, circle }).onConflictDoNothing();
  await notify({ userId: otherId, actorId: viewerId, type: "friend_request" });
}

export async function acceptRequest(viewerId: string, otherId: string, circle: Circle = "friends") {
  await requireReachable(viewerId, otherId);
  const [request] = await db.delete(friendRequests).where(requestBetween(otherId, viewerId)).returning();
  if (!request) throw new UserError("That request is no longer there.");
  await db
    .insert(friendships)
    .values([
      { userId: viewerId, friendId: otherId, circle },
      { userId: otherId, friendId: viewerId, circle: request.circle },
    ])
    .onConflictDoNothing();
  await notify({ userId: otherId, actorId: viewerId, type: "friend_accepted" });
}

/** Declines a request the viewer received, or withdraws one they sent. The other side is not told. */
export const dropRequest = (viewerId: string, otherId: string) =>
  db.delete(friendRequests).where(or(requestBetween(viewerId, otherId), requestBetween(otherId, viewerId)));

export const removeFriend = (viewerId: string, otherId: string) =>
  db
    .delete(friendships)
    .where(
      or(
        and(eq(friendships.userId, viewerId), eq(friendships.friendId, otherId)),
        and(eq(friendships.userId, otherId), eq(friendships.friendId, viewerId)),
      ),
    );

export const setCircle = (viewerId: string, otherId: string, circle: Circle) =>
  db
    .update(friendships)
    .set({ circle })
    .where(and(eq(friendships.userId, viewerId), eq(friendships.friendId, otherId)));

export async function blockPerson(viewerId: string, otherId: string) {
  if (viewerId === otherId) throw new UserError("You cannot block yourself.");
  await db.insert(blocks).values({ blockerId: viewerId, blockedId: otherId }).onConflictDoNothing();
  await removeFriend(viewerId, otherId);
  await dropRequest(viewerId, otherId);
}

export const unblockPerson = (viewerId: string, otherId: string) =>
  db.delete(blocks).where(and(eq(blocks.blockerId, viewerId), eq(blocks.blockedId, otherId)));

export function searchAllUsers(query: string) {
  const term = `%${query.trim().toLowerCase()}%`;
  return db
    .select({
      ...personColumns,
      email: users.email,
      role: users.role,
      suspendedAt: users.suspendedAt,
      createdAt: users.createdAt,
      removed: sql<number>`(select count(*) from cases c where c.author_id = ${sql.raw('"users"."id"')} and c.state = 'removed')`,
    })
    .from(users)
    .where(query ? or(like(users.username, term), like(users.email, term), like(users.displayName, term)) : undefined)
    .orderBy(desc(users.createdAt))
    .limit(100);
}

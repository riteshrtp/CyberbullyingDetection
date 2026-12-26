import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { Analysis } from "../moderation/types";
import type { Viewer } from "./auth";
import { type Audience, cases, comments, db, friendships, likes, media, posts, users } from "./db";
import { UserError } from "./errors";
import { deleteImage, saveImage } from "./media";
import { analyzeText, fileReport, openCase, statusFor } from "./moderation";
import { notify, notifyMentions } from "./notify";
import { type Person, personColumns } from "./people";
import { withinLimit } from "./rate-limit";
import { notBlocked, visibleTo } from "./visibility";

const PAGE_SIZE = 15;
const MAX_POST_LENGTH = 2000;

export type Outcome = { status: "published" | "asking" | "held" | "rejected"; analysis: Analysis };

export type PostView = {
  id: string;
  body: string;
  audience: Audience;
  createdAt: Date;
  author: Person;
  wallOwner: Person | null;
  photo: { id: string; width: number; height: number } | null;
  likes: number;
  liked: boolean;
  comments: number;
  sharedPostId: string | null;
  shared: Omit<PostView, "shared"> | null;
};

const owners = alias(users, "wall_owners");

function selectPosts(viewerId: string) {
  return db
    .select({
      id: posts.id,
      body: posts.body,
      audience: posts.audience,
      createdAt: posts.createdAt,
      sharedPostId: posts.sharedPostId,
      author: personColumns,
      wallOwner: {
        id: owners.id,
        username: owners.username,
        displayName: owners.displayName,
        avatarId: owners.avatarId,
      },
      photo: { id: media.id, width: media.width, height: media.height },
      likes: sql<number>`(select count(*) from ${likes} l where l.post_id = ${posts.id})`,
      liked: sql<number>`exists (select 1 from ${likes} l where l.post_id = ${posts.id} and l.user_id = ${viewerId})`,
      comments: sql<number>`(select count(*) from ${comments} c where c.post_id = ${posts.id} and c.status = 'published')`,
    })
    .from(posts)
    .innerJoin(users, eq(users.id, posts.authorId))
    .leftJoin(owners, eq(owners.id, posts.wallOwnerId))
    .leftJoin(media, eq(media.id, posts.mediaId))
    .$dynamic();
}

/** Loads the posts that were shared, but only those this viewer may see themselves. */
async function withShared(viewerId: string, rows: Awaited<ReturnType<typeof selectPosts>>): Promise<PostView[]> {
  const ids = rows.flatMap((row) => row.sharedPostId ?? []);
  const originals = ids.length
    ? await selectPosts(viewerId).where(and(inArray(posts.id, ids), visibleTo(viewerId)))
    : [];
  const view = (row: (typeof rows)[number]) => ({ ...row, liked: Boolean(row.liked) });
  return rows.map((row) => {
    const original = originals.find((o) => o.id === row.sharedPostId);
    return { ...view(row), shared: original ? view(original) : null };
  });
}

export type Feed = { kind: "home" } | { kind: "everyone" } | { kind: "wall"; userId: string } | { kind: "photos" };

export async function listPosts(viewer: Viewer, feed: Feed, before?: number) {
  const scope = {
    home: () =>
      or(
        eq(posts.authorId, viewer.id),
        eq(posts.wallOwnerId, viewer.id),
        sql`exists (select 1 from ${friendships} f where f.user_id = ${viewer.id} and f.friend_id = ${posts.authorId})`,
      ),
    everyone: () => eq(posts.audience, "public"),
    wall: () => {
      const userId = feed.kind === "wall" ? feed.userId : "";
      return or(eq(posts.wallOwnerId, userId), and(eq(posts.authorId, userId), isNull(posts.wallOwnerId)));
    },
    photos: () => isNotNull(posts.mediaId),
  }[feed.kind]();

  const rows = await selectPosts(viewer.id)
    .where(and(visibleTo(viewer.id), scope, before ? lt(posts.createdAt, new Date(before)) : undefined))
    .orderBy(desc(posts.createdAt))
    .limit(PAGE_SIZE + 1);
  const page = await withShared(viewer.id, rows.slice(0, PAGE_SIZE));
  return { posts: page, next: rows.length > PAGE_SIZE ? page.at(-1)?.createdAt.getTime() : undefined };
}

export async function getPost(viewer: Viewer, id: string): Promise<PostView | null> {
  const rows = await selectPosts(viewer.id).where(and(eq(posts.id, id), visibleTo(viewer.id)));
  return (await withShared(viewer.id, rows))[0] ?? null;
}

const canSee = async (userId: string, postId: string) => {
  const [row] = await db
    .select({ id: posts.id })
    .from(posts)
    .where(and(eq(posts.id, postId), visibleTo(userId)));
  return Boolean(row);
};

async function requirePost(viewer: Viewer, id: string) {
  const [post] = await db
    .select()
    .from(posts)
    .where(and(eq(posts.id, id), visibleTo(viewer.id)));
  if (!post) throw new UserError("That post is no longer available.");
  return post;
}

type NewPost = {
  body: string;
  audience: Audience;
  photo?: File | null;
  wallOwnerId?: string | null;
  sharedPostId?: string | null;
};

export async function createPost(viewer: Viewer, input: NewPost): Promise<Outcome> {
  const body = input.body.trim();
  const { photo, sharedPostId } = input;
  const wallOwnerId = input.wallOwnerId === viewer.id ? null : (input.wallOwnerId ?? null);
  if (!body && !photo && !sharedPostId) throw new UserError("Write something or add a photo first.");
  if (body.length > MAX_POST_LENGTH) throw new UserError(`Keep it under ${MAX_POST_LENGTH} characters.`);
  if (!(await withinLimit(`post:${viewer.id}`, 20, 600))) {
    throw new UserError("You are posting very quickly. Take a short break and try again.");
  }

  if (wallOwnerId) {
    const friend = await db.query.friendships.findFirst({
      where: and(eq(friendships.userId, wallOwnerId), eq(friendships.friendId, viewer.id)),
    });
    if (!friend) throw new UserError("You can only write on a friend's wall.");
    if (input.audience === "public")
      throw new UserError("Posts on a friend's wall can be seen by their friends at most.");
  }
  let originalId: string | null = null;
  if (sharedPostId) {
    const original = await requirePost(viewer, sharedPostId);
    if (original.audience !== "public") throw new UserError("Only public posts can be shared.");
    // Sharing a share points at the first post, so credit stays with whoever wrote it.
    originalId = original.sharedPostId ?? original.id;
    if (originalId !== original.id) await requirePost(viewer, originalId);
  }

  const analysis = await analyzeText(body);
  const status = statusFor(analysis, Boolean(wallOwnerId));
  const mediaId = photo ? await saveImage(viewer.id, photo, "photo") : null;
  const [post] = await db
    .insert(posts)
    .values({
      authorId: viewer.id,
      wallOwnerId,
      body,
      mediaId,
      sharedPostId: originalId,
      audience: input.audience,
      status,
    })
    .returning({ id: posts.id });
  if (!post) throw new Error("Post was not created");

  if (status === "published") {
    if (wallOwnerId) await notify({ userId: wallOwnerId, actorId: viewer.id, type: "wall_post", postId: post.id });
    if (originalId) {
      const original = await db.query.posts.findFirst({ where: eq(posts.id, originalId) });
      if (original && (await canSee(original.authorId, post.id))) {
        await notify({ userId: original.authorId, actorId: viewer.id, type: "share", postId: post.id });
      }
    }
    await notifyMentions(viewer.id, body, post.id, (id) => canSee(id, post.id));
  } else {
    await openCase(
      { subjectType: "post", subjectId: post.id, authorId: viewer.id, recipientId: wallOwnerId, body, mediaId },
      analysis,
      status,
    );
    if (status === "asking" && wallOwnerId) {
      await notify({ userId: wallOwnerId, actorId: viewer.id, type: "wall_ask" });
    }
  }
  return { status, analysis };
}

export async function createComment(viewer: Viewer, postId: string, text: string): Promise<Outcome> {
  const body = text.trim();
  if (!body) throw new UserError("Write a comment first.");
  if (body.length > 1000) throw new UserError("Keep comments under 1000 characters.");
  const post = await requirePost(viewer, postId);
  if (!(await withinLimit(`comment:${viewer.id}`, 40, 600))) {
    throw new UserError("You are commenting very quickly. Take a short break and try again.");
  }
  const analysis = await analyzeText(body);
  const status = statusFor(analysis, false);
  const [comment] = await db
    .insert(comments)
    .values({ postId, authorId: viewer.id, body, status })
    .returning({ id: comments.id });
  if (!comment) throw new Error("Comment was not created");
  if (status === "published") {
    await notify({ userId: post.authorId, actorId: viewer.id, type: "comment", postId });
    await notifyMentions(viewer.id, body, postId, async (id) => id !== post.authorId && canSee(id, postId));
  } else {
    await openCase({ subjectType: "comment", subjectId: comment.id, authorId: viewer.id, body }, analysis, status);
  }
  return { status, analysis };
}

export function listComments(viewer: Viewer, postId: string) {
  return db
    .select({ id: comments.id, body: comments.body, createdAt: comments.createdAt, author: personColumns })
    .from(comments)
    .innerJoin(users, eq(users.id, comments.authorId))
    .where(
      and(
        eq(comments.postId, postId),
        eq(comments.status, "published"),
        isNull(users.suspendedAt),
        notBlocked(viewer.id, comments.authorId),
      ),
    )
    .orderBy(asc(comments.createdAt))
    .limit(200);
}

export async function toggleLike(viewer: Viewer, postId: string) {
  const post = await requirePost(viewer, postId);
  const removed = await db
    .delete(likes)
    .where(and(eq(likes.postId, postId), eq(likes.userId, viewer.id)))
    .returning();
  if (removed.length) return;
  await db.insert(likes).values({ postId, userId: viewer.id }).onConflictDoNothing();
  if (await withinLimit(`like:${viewer.id}:${postId}`, 1, 86_400)) {
    await notify({ userId: post.authorId, actorId: viewer.id, type: "like", postId });
  }
}

/** Authors can delete their posts, and people can clear posts from their own wall. */
export async function deletePost(viewer: Viewer, id: string) {
  const [post] = await db
    .delete(posts)
    .where(and(eq(posts.id, id), or(eq(posts.authorId, viewer.id), eq(posts.wallOwnerId, viewer.id))))
    .returning();
  if (!post) throw new UserError("You cannot delete that post.");
  // A photo in an open case is evidence, so it outlives the post until someone has looked at it.
  const evidence =
    post.mediaId &&
    (await db.query.cases.findFirst({ where: and(eq(cases.mediaId, post.mediaId), eq(cases.state, "open")) }));
  if (post.mediaId && !evidence) await deleteImage(post.mediaId);
}

/** Authors can delete their comments, and post authors can tidy up under their own posts. */
export async function deleteComment(viewer: Viewer, id: string) {
  const comment = await db.query.comments.findFirst({ where: eq(comments.id, id) });
  const post = comment && (await db.query.posts.findFirst({ where: eq(posts.id, comment.postId) }));
  if (!comment || (comment.authorId !== viewer.id && post?.authorId !== viewer.id)) {
    throw new UserError("You cannot delete that comment.");
  }
  await db.delete(comments).where(eq(comments.id, id));
}

export async function report(viewer: Viewer, type: "post" | "comment", id: string, reason: string) {
  if (!(await withinLimit(`report:${viewer.id}`, 20, 3600))) {
    throw new UserError("You have sent a lot of reports. Moderators will get to them; try again later.");
  }
  if (type === "comment") {
    const comment = await db.query.comments.findFirst({
      where: and(eq(comments.id, id), eq(comments.status, "published")),
    });
    if (!comment) throw new UserError("That comment is no longer available.");
    await requirePost(viewer, comment.postId);
    await fileReport(
      viewer,
      { subjectType: type, subjectId: id, authorId: comment.authorId, body: comment.body },
      reason,
    );
  } else {
    const post = await requirePost(viewer, id);
    const { authorId, body, mediaId, wallOwnerId } = post;
    await fileReport(
      viewer,
      { subjectType: type, subjectId: id, authorId, body, mediaId, recipientId: wallOwnerId },
      reason,
    );
  }
}

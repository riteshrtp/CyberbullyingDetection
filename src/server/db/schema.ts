import { sql } from "drizzle-orm";
import {
  type AnySQLiteColumn,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { CATEGORIES, type Signal } from "../../moderation/types";

const id = () =>
  text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID());
const createdAt = () =>
  integer({ mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date());
const time = () => integer({ mode: "timestamp_ms" });

export const ROLES = ["member", "moderator", "admin"] as const;
export const AUDIENCES = ["public", "friends", "family", "private"] as const;
export const CIRCLES = ["friends", "family"] as const;
/**
 * published  visible to its audience
 * asking     hidden until the person whose wall it is on decides
 * held       hidden until a moderator decides
 * rejected   not published; the author can appeal
 */
export const CONTENT_STATUSES = ["published", "asking", "held", "rejected"] as const;
export const CASE_STATES = ["open", "asking", "approved", "removed"] as const;
export const NOTIFICATION_TYPES = [
  "friend_request",
  "friend_accepted",
  "like",
  "comment",
  "share",
  "mention",
  "wall_post",
  "wall_ask",
  "case_approved",
  "case_removed",
] as const;

export const users = sqliteTable("users", {
  id: id(),
  username: text().notNull().unique(),
  email: text().notNull().unique(),
  passwordHash: text().notNull(),
  displayName: text().notNull(),
  bio: text().notNull().default(""),
  school: text().notNull().default(""),
  university: text().notNull().default(""),
  employer: text().notNull().default(""),
  avatarId: text().references((): AnySQLiteColumn => media.id, { onDelete: "set null" }),
  role: text({ enum: ROLES }).notNull().default("member"),
  suspendedAt: time(),
  createdAt: createdAt(),
});

export const sessions = sqliteTable(
  "sessions",
  {
    /** SHA-256 of the cookie value, so a leaked database cannot be used to sign in. */
    tokenHash: text().primaryKey(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: integer({ mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("sessions_user").on(t.userId)],
);

export const passwordResets = sqliteTable("password_resets", {
  tokenHash: text().primaryKey(),
  userId: text()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: integer({ mode: "timestamp_ms" }).notNull(),
});

export const media = sqliteTable("media", {
  id: id(),
  ownerId: text()
    .notNull()
    .references((): AnySQLiteColumn => users.id, { onDelete: "cascade" }),
  kind: text({ enum: ["avatar", "photo"] }).notNull(),
  width: integer().notNull(),
  height: integer().notNull(),
  createdAt: createdAt(),
});

export const posts = sqliteTable(
  "posts",
  {
    id: id(),
    authorId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** Set when the post was written on someone else's wall. */
    wallOwnerId: text().references(() => users.id, { onDelete: "cascade" }),
    body: text().notNull(),
    mediaId: text().references(() => media.id, { onDelete: "set null" }),
    sharedPostId: text().references((): AnySQLiteColumn => posts.id, { onDelete: "set null" }),
    audience: text({ enum: AUDIENCES }).notNull().default("friends"),
    status: text({ enum: CONTENT_STATUSES }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index("posts_created").on(t.status, t.createdAt),
    index("posts_author").on(t.authorId, t.createdAt),
    index("posts_wall").on(t.wallOwnerId, t.createdAt),
    index("posts_media").on(t.mediaId),
  ],
);

export const comments = sqliteTable(
  "comments",
  {
    id: id(),
    postId: text()
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    authorId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    body: text().notNull(),
    status: text({ enum: CONTENT_STATUSES }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("comments_post").on(t.postId, t.createdAt)],
);

export const likes = sqliteTable(
  "likes",
  {
    postId: text()
      .notNull()
      .references(() => posts.id, { onDelete: "cascade" }),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.postId, t.userId] })],
);

export const friendRequests = sqliteTable(
  "friend_requests",
  {
    fromId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    toId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The circle the sender will put the other person in. */
    circle: text({ enum: CIRCLES }).notNull().default("friends"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.fromId, t.toId] }), index("friend_requests_to").on(t.toId)],
);

/** Two rows per friendship, because each side picks their own circle for the other. */
export const friendships = sqliteTable(
  "friendships",
  {
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    friendId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    circle: text({ enum: CIRCLES }).notNull().default("friends"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.friendId] })],
);

export const blocks = sqliteTable(
  "blocks",
  {
    blockerId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    blockedId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.blockerId, t.blockedId] }), index("blocks_blocked").on(t.blockedId)],
);

export const notifications = sqliteTable(
  "notifications",
  {
    id: id(),
    userId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    actorId: text().references(() => users.id, { onDelete: "cascade" }),
    type: text({ enum: NOTIFICATION_TYPES }).notNull(),
    postId: text().references(() => posts.id, { onDelete: "cascade" }),
    readAt: time(),
    createdAt: createdAt(),
  },
  (t) => [index("notifications_user").on(t.userId, t.createdAt)],
);

/** Everything the engine stopped, or a person reported, with what was decided and by whom. */
export const cases = sqliteTable(
  "cases",
  {
    id: id(),
    subjectType: text({ enum: ["post", "comment"] }).notNull(),
    subjectId: text().notNull(),
    authorId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The person a wall post was written to. */
    recipientId: text().references(() => users.id, { onDelete: "set null" }),
    /** Copy of the text, so evidence survives if the author deletes the original. */
    body: text().notNull(),
    mediaId: text(),
    origin: text({ enum: ["engine", "report"] }).notNull(),
    verdict: text({ enum: ["allow", "review", "block"] }).notNull(),
    category: text({ enum: CATEGORIES }),
    score: real().notNull(),
    signals: text({ mode: "json" }).$type<Signal[]>().notNull(),
    state: text({ enum: CASE_STATES }).notNull(),
    appeal: text(),
    appealedAt: time(),
    note: text(),
    reviewerId: text().references(() => users.id, { onDelete: "set null" }),
    reviewedAt: time(),
    createdAt: createdAt(),
  },
  (t) => [
    index("cases_state").on(t.state, t.createdAt),
    index("cases_author").on(t.authorId, t.createdAt),
    index("cases_subject").on(t.subjectType, t.subjectId),
  ],
);

export const reports = sqliteTable(
  "reports",
  {
    caseId: text()
      .notNull()
      .references(() => cases.id, { onDelete: "cascade" }),
    reporterId: text()
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reason: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.caseId, t.reporterId] })],
);

export const lexicon = sqliteTable(
  "lexicon",
  {
    id: id(),
    term: text().notNull(),
    category: text({ enum: CATEGORIES }).notNull(),
    severity: integer().$type<1 | 2 | 3>().notNull(),
    kind: text({ enum: ["flag", "allow"] }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("lexicon_term").on(sql`lower(${t.term})`, t.kind)],
);

export const settings = sqliteTable("settings", {
  key: text().primaryKey(),
  value: text({ mode: "json" }).notNull(),
});

export const auditLog = sqliteTable(
  "audit_log",
  {
    id: id(),
    actorId: text().references(() => users.id, { onDelete: "set null" }),
    action: text().notNull(),
    detail: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("audit_created").on(t.createdAt)],
);

export const rateLimits = sqliteTable("rate_limits", {
  key: text().primaryKey(),
  count: integer().notNull(),
  resetAt: integer().notNull(),
});

export type User = typeof users.$inferSelect;
export type Audience = (typeof AUDIENCES)[number];
export type Circle = (typeof CIRCLES)[number];
export type Case = typeof cases.$inferSelect;
export type LexiconRow = typeof lexicon.$inferSelect;

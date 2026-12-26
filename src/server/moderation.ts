import { and, asc, count, desc, eq, gte, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { type Analyzer, createAnalyzer } from "../moderation/analyze";
import type { ModelFile } from "../moderation/model";
import modelFile from "../moderation/model.json";
import {
  type Analysis,
  type Category,
  DEFAULT_THRESHOLDS,
  type LexiconEntry,
  type Thresholds,
} from "../moderation/types";
import { isModerator, type Viewer } from "./auth";
import { scoreInContext } from "./context-model";
import { auditLog, type Case, cases, comments, db, lexicon, posts, reports, settings, users } from "./db";
import { UserError } from "./errors";
import { notify } from "./notify";
import { personColumns } from "./people";

const model = modelFile as unknown as ModelFile;

// ── Engine ────────────────────────────────────────────────────────────────────

const REFRESH_MS = 15_000;
const cached = globalThis as { kindredAnalyzer?: { at: number; analyze: Promise<Analyzer> } };

export async function getThresholds(): Promise<Thresholds> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, "thresholds") });
  return (row?.value as Thresholds | undefined) ?? DEFAULT_THRESHOLDS;
}

/** Rebuilt when an administrator changes something, and periodically for other server processes. */
function getAnalyzer(): Promise<Analyzer> {
  const current = cached.kindredAnalyzer;
  if (current && Date.now() - current.at < REFRESH_MS) return current.analyze;
  const analyze = (async () => {
    const [entries, thresholds] = await Promise.all([db.select().from(lexicon), getThresholds()]);
    return createAnalyzer({ lexicon: entries, model, thresholds });
  })();
  cached.kindredAnalyzer = { at: Date.now(), analyze };
  analyze.catch(() => {
    cached.kindredAnalyzer = undefined;
  });
  return analyze;
}

const resetAnalyzer = () => {
  cached.kindredAnalyzer = undefined;
};

export async function analyzeText(text: string): Promise<Analysis> {
  const analyze = await getAnalyzer();
  return analyze(text, await scoreInContext(analyze.contextText(text)));
}

/** Threats and encouragement to self-harm are never passed to the person they target. */
const NEVER_SHOWN_TO_RECIPIENT: ReadonlySet<Category | null> = new Set<Category>(["threat", "self_harm"]);

export function statusFor(analysis: Analysis, hasRecipient: boolean) {
  if (analysis.verdict === "allow") return "published" as const;
  if (analysis.verdict === "block") return "rejected" as const;
  return hasRecipient && !NEVER_SHOWN_TO_RECIPIENT.has(analysis.category) ? ("asking" as const) : ("held" as const);
}

const STATE_FOR = { asking: "asking", held: "open", rejected: "removed" } as const;

type Subject = Pick<Case, "subjectType" | "subjectId" | "authorId" | "body"> & {
  recipientId?: string | null;
  mediaId?: string | null;
};

export async function openCase(subject: Subject, analysis: Analysis, status: keyof typeof STATE_FOR) {
  await db.insert(cases).values({
    ...subject,
    origin: "engine",
    verdict: analysis.verdict,
    category: analysis.category,
    score: analysis.score,
    signals: analysis.signals,
    state: STATE_FOR[status],
  });
}

// ── Decisions ─────────────────────────────────────────────────────────────────

const log = (actorId: string, action: string, detail: string) =>
  db.insert(auditLog).values({ actorId, action, detail });

async function setContentStatus(
  item: Pick<Case, "subjectType" | "subjectId">,
  status: "published" | "rejected" | "held",
  audience?: "private",
) {
  if (item.subjectType === "comment") {
    await db.update(comments).set({ status }).where(eq(comments.id, item.subjectId));
  } else {
    await db
      .update(posts)
      .set(audience ? { status, audience } : { status })
      .where(eq(posts.id, item.subjectId));
  }
}

async function postIdOf(item: Case) {
  if (item.subjectType === "post") {
    return (await db.query.posts.findFirst({ columns: { id: true }, where: eq(posts.id, item.subjectId) }))?.id;
  }
  return (await db.query.comments.findFirst({ where: eq(comments.id, item.subjectId) }))?.postId;
}

/** A moderator's decision. It is final: the case closes and the author is told. */
export async function decideCase(moderator: Viewer, caseId: string, decision: "approved" | "removed", note: string) {
  if (!isModerator(moderator)) throw new UserError("Only moderators can do that.");
  const item = await db.query.cases.findFirst({ where: eq(cases.id, caseId) });
  if (item?.state !== "open") throw new UserError("Someone has already decided this one.");
  if (item.authorId === moderator.id) throw new UserError("You cannot decide on your own post. Ask another moderator.");

  const claimed = await db
    .update(cases)
    .set({ state: decision, note: note || null, reviewerId: moderator.id, reviewedAt: new Date() })
    .where(and(eq(cases.id, caseId), eq(cases.state, "open")))
    .returning({ id: cases.id });
  if (!claimed.length) throw new UserError("Someone has already decided this one.");

  await setContentStatus(item, decision === "approved" ? "published" : "rejected");
  // If a report was dismissed the author never knew about it, so there is nothing to tell them.
  if (decision === "removed" || item.origin === "engine") {
    await notify({
      userId: item.authorId,
      type: decision === "approved" ? "case_approved" : "case_removed",
      postId: decision === "approved" ? await postIdOf(item) : null,
    });
  }
  await log(moderator.id, decision === "approved" ? "Published" : "Removed", `“${item.body.slice(0, 120)}”`);
}

/** The owner of a wall decides on a message the engine was unsure about. */
export async function answerWallAsk(viewer: Viewer, caseId: string, answer: "accept" | "decline" | "report") {
  const state = { accept: "approved", decline: "removed", report: "open" } as const;
  const [item] = await db
    .update(cases)
    .set(
      answer === "report" ? { state: "open" } : { state: state[answer], reviewerId: viewer.id, reviewedAt: new Date() },
    )
    .where(and(eq(cases.id, caseId), eq(cases.recipientId, viewer.id), eq(cases.state, "asking")))
    .returning();
  if (!item) throw new UserError("That message is no longer waiting for you.");

  if (answer === "accept") {
    // Accepted messages stay between the two people; the wall does not amplify them.
    await setContentStatus(item, "published", "private");
  } else if (answer === "decline") {
    await setContentStatus(item, "rejected");
  } else {
    await setContentStatus(item, "held");
    await db
      .insert(reports)
      .values({ caseId: item.id, reporterId: viewer.id, reason: "Sent to me and I reported it" })
      .onConflictDoNothing();
  }
}

export async function appeal(viewer: Viewer, caseId: string, message: string) {
  const updated = await db
    .update(cases)
    .set({ state: "open", appeal: message, appealedAt: new Date() })
    .where(
      and(
        eq(cases.id, caseId),
        eq(cases.authorId, viewer.id),
        eq(cases.state, "removed"),
        isNull(cases.appealedAt),
        // A person's decision is final; only the engine's can be appealed.
        isNull(cases.reviewerId),
      ),
    )
    .returning({ id: cases.id });
  if (!updated.length) throw new UserError("This decision cannot be appealed.");
}

/** Adds a report to the open case for this item, or opens one. */
export async function fileReport(viewer: Viewer, subject: Subject, reason: string) {
  if (subject.authorId === viewer.id) throw new UserError("You cannot report your own post.");
  let open = await db.query.cases.findFirst({
    where: and(
      eq(cases.subjectType, subject.subjectType),
      eq(cases.subjectId, subject.subjectId),
      eq(cases.state, "open"),
    ),
  });
  if (!open) {
    const analysis = await analyzeText(subject.body);
    [open] = await db
      .insert(cases)
      .values({
        ...subject,
        origin: "report",
        verdict: analysis.verdict,
        category: analysis.category,
        score: analysis.score,
        signals: analysis.signals,
        state: "open",
      })
      .returning();
  }
  if (open) await db.insert(reports).values({ caseId: open.id, reporterId: viewer.id, reason }).onConflictDoNothing();
}

// ── Reading ───────────────────────────────────────────────────────────────────

const recipients = alias(users, "recipients");
const reviewers = alias(users, "reviewers");

const reportCount = sql<number>`(select count(*) from ${reports} r where r.case_id = ${cases.id})`;

export async function listCases(filter: "open" | "decided") {
  const rows = await db
    .select({
      case: cases,
      author: personColumns,
      recipient: { username: recipients.username, displayName: recipients.displayName },
      reviewer: { username: reviewers.username, displayName: reviewers.displayName },
      reports: reportCount,
    })
    .from(cases)
    .innerJoin(users, eq(users.id, cases.authorId))
    .leftJoin(recipients, eq(recipients.id, cases.recipientId))
    .leftJoin(reviewers, eq(reviewers.id, cases.reviewerId))
    .where(filter === "open" ? eq(cases.state, "open") : inArray(cases.state, ["approved", "removed"]))
    .orderBy(
      // Most serious first, then oldest, so nothing waits forever.
      ...(filter === "open"
        ? [desc(sql`${cases.category} in ('threat', 'self_harm')`), desc(reportCount), asc(cases.createdAt)]
        : [desc(sql`coalesce(${cases.reviewedAt}, ${cases.createdAt})`)]),
    )
    .limit(100);
  const reasons = rows.length
    ? await db
        .select({ caseId: reports.caseId, reason: reports.reason })
        .from(reports)
        .where(
          inArray(
            reports.caseId,
            rows.map((r) => r.case.id),
          ),
        )
    : [];
  return rows.map((row) => ({
    ...row,
    reasons: reasons.filter((r) => r.caseId === row.case.id).map((r) => r.reason),
  }));
}

export async function openCaseCount() {
  const [row] = await db.select({ n: count() }).from(cases).where(eq(cases.state, "open"));
  return row?.n ?? 0;
}

/** What happened to the viewer's own posts, including the reasons. */
export function listOwnCases(viewerId: string) {
  return db.query.cases.findMany({
    where: and(
      eq(cases.authorId, viewerId),
      // Reports that led to nothing stay private to protect whoever reported.
      sql`(${cases.origin} = 'engine' or ${cases.state} = 'removed')`,
    ),
    orderBy: desc(cases.createdAt),
    limit: 50,
  });
}

export function listWallAsks(viewerId: string) {
  return db
    .select({ case: cases, author: personColumns })
    .from(cases)
    .innerJoin(users, eq(users.id, cases.authorId))
    .where(and(eq(cases.recipientId, viewerId), eq(cases.state, "asking")))
    .orderBy(desc(cases.createdAt));
}

export async function getOverview(days = 14) {
  const since = new Date(Date.now() - days * 86_400_000);
  const day = sql<string>`date(${cases.createdAt} / 1000, 'unixepoch')`;
  const [[people], [published], [stopped], [waiting], [appeals], [overturned], byCategory, byDay] = await Promise.all([
    db.select({ n: count() }).from(users).where(isNull(users.suspendedAt)),
    db
      .select({ n: count() })
      .from(posts)
      .where(and(eq(posts.status, "published"), gte(posts.createdAt, since))),
    db
      .select({ n: count() })
      .from(cases)
      .where(and(eq(cases.origin, "engine"), gte(cases.createdAt, since))),
    db.select({ n: count() }).from(cases).where(eq(cases.state, "open")),
    db.select({ n: count() }).from(cases).where(isNotNull(cases.appealedAt)),
    db
      .select({ n: count() })
      .from(cases)
      .where(and(isNotNull(cases.appealedAt), eq(cases.state, "approved"))),
    db
      .select({ category: cases.category, n: count() })
      .from(cases)
      .where(and(gte(cases.createdAt, since), isNotNull(cases.category)))
      .groupBy(cases.category)
      .orderBy(desc(count())),
    db
      .select({ day, verdict: cases.verdict, n: count() })
      .from(cases)
      .where(and(eq(cases.origin, "engine"), gte(cases.createdAt, since)))
      .groupBy(day, cases.verdict),
  ]);
  const series = Array.from({ length: days }, (_, i) => {
    const date = new Date(Date.now() - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    const of = (verdict: string) => byDay.find((d) => d.day === date && d.verdict === verdict)?.n ?? 0;
    return { date, held: of("review"), blocked: of("block") };
  });
  return {
    people: people?.n ?? 0,
    published: published?.n ?? 0,
    stopped: stopped?.n ?? 0,
    waiting: waiting?.n ?? 0,
    appeals: appeals?.n ?? 0,
    overturned: overturned?.n ?? 0,
    byCategory,
    series,
  };
}

// ── Administration ────────────────────────────────────────────────────────────

const requireAdminRole = (viewer: Viewer) => {
  if (viewer.role !== "admin") throw new UserError("Only administrators can do that.");
};

export const listLexicon = (query: string) =>
  db
    .select()
    .from(lexicon)
    .where(query ? sql`instr(lower(${lexicon.term}), ${query.toLowerCase()}) > 0` : undefined)
    .orderBy(lexicon.kind, lexicon.category, lexicon.term);

export async function addWord(admin: Viewer, entry: LexiconEntry) {
  requireAdminRole(admin);
  const term = entry.term.trim().toLowerCase().replace(/\s+/g, " ");
  const added = await db
    .insert(lexicon)
    .values({ ...entry, term })
    .onConflictDoNothing()
    .returning({ id: lexicon.id });
  if (!added.length) throw new UserError(`“${term}” is already on the list.`);
  resetAnalyzer();
  await log(admin.id, entry.kind === "flag" ? "Added a word" : "Added an exception", term);
}

export async function removeWord(admin: Viewer, id: string) {
  requireAdminRole(admin);
  const [row] = await db.delete(lexicon).where(eq(lexicon.id, id)).returning();
  resetAnalyzer();
  if (row) await log(admin.id, "Removed a word", row.term);
}

export async function setThresholds(admin: Viewer, value: Thresholds) {
  requireAdminRole(admin);
  if (value.review >= value.block) throw new UserError("The hold level has to be lower than the block level.");
  await db
    .insert(settings)
    .values({ key: "thresholds", value })
    .onConflictDoUpdate({ target: settings.key, set: { value } });
  resetAnalyzer();
  await log(
    admin.id,
    "Changed sensitivity",
    `Hold at ${Math.round(value.review * 100)}, block at ${Math.round(value.block * 100)}`,
  );
}

export async function setRole(admin: Viewer, userId: string, role: "member" | "moderator" | "admin") {
  requireAdminRole(admin);
  if (userId === admin.id) throw new UserError("You cannot change your own role.");
  const [user] = await db.update(users).set({ role }).where(eq(users.id, userId)).returning();
  if (user) await log(admin.id, "Changed a role", `@${user.username} is now ${role}`);
}

export async function setSuspended(moderator: Viewer, userId: string, suspended: boolean) {
  if (!isModerator(moderator)) throw new UserError("Only moderators can do that.");
  const user = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (!user || userId === moderator.id) throw new UserError("You cannot suspend this account.");
  if (user.role !== "member" && moderator.role !== "admin") {
    throw new UserError("Only administrators can suspend moderators.");
  }
  // Sessions of suspended people stop working at once: getViewer checks suspendedAt.
  await db
    .update(users)
    .set({ suspendedAt: suspended ? new Date() : null })
    .where(eq(users.id, userId));
  await log(moderator.id, suspended ? "Suspended" : "Restored", `@${user.username}`);
}

export const listAudit = () =>
  db
    .select({
      id: auditLog.id,
      action: auditLog.action,
      detail: auditLog.detail,
      createdAt: auditLog.createdAt,
      actor: { username: users.username, displayName: users.displayName },
    })
    .from(auditLog)
    .leftJoin(users, eq(users.id, auditLog.actorId))
    .orderBy(desc(auditLog.createdAt))
    .limit(100);

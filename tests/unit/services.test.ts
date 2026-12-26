import { eq } from "drizzle-orm";
import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";
import type { Viewer } from "@/server/auth";
import { bootstrap } from "@/server/bootstrap";
import { cases, db, posts, reports, users } from "@/server/db";
import { readImage } from "@/server/media";
import * as moderation from "@/server/moderation";
import { listNotifications } from "@/server/notify";
import { hashPassword, verifyPassword } from "@/server/password";
import * as people from "@/server/people";
import * as feed from "@/server/posts";

let sequence = 0;
async function person(name: string, role: Viewer["role"] = "member") {
  const username = `${name}_${++sequence}`;
  const [user] = await db
    .insert(users)
    .values({ username, displayName: name, email: `${username}@example.com`, passwordHash: "x", role })
    .returning();
  return user as Viewer;
}

async function befriend(a: Viewer, b: Viewer, circleOfA: "friends" | "family" = "friends") {
  await people.sendRequest(a.id, b.id, circleOfA);
  await people.acceptRequest(b.id, a.id);
}

const bodies = async (viewer: Viewer, kind: "home" | "everyone" | "photos" = "home") =>
  (await feed.listPosts(viewer, { kind })).posts.map((post) => post.body);
const lastPost = async (author: Viewer) => {
  const all = await db.select().from(posts).where(eq(posts.authorId, author.id));
  return all.at(-1) as (typeof all)[number];
};
const lastCase = async (author: Viewer) => {
  const all = await db.select().from(cases).where(eq(cases.authorId, author.id));
  return all.at(-1) as (typeof all)[number];
};
const png = async () =>
  new File(
    [
      new Uint8Array(
        await sharp({ create: { width: 40, height: 30, channels: 3, background: "teal" } })
          .withExif({ IFD0: { Copyright: "secret" } })
          .png()
          .toBuffer(),
      ),
    ],
    "a.png",
  );

beforeAll(bootstrap);

describe("passwords", () => {
  it("verifies the right password only, and salts each hash", async () => {
    const [one, two] = await Promise.all([hashPassword("correct horse"), hashPassword("correct horse")]);
    expect(one).not.toBe(two);
    expect(await verifyPassword("correct horse", one)).toBe(true);
    expect(await verifyPassword("wrong horse", one)).toBe(false);
  });
});

describe("who can see a post", () => {
  it("follows the audience", async () => {
    const [author, friend, relative, stranger] = [
      await person("author"),
      await person("friend"),
      await person("relative"),
      await person("stranger"),
    ];
    await befriend(author, friend);
    await befriend(author, relative, "family");
    for (const audience of ["public", "friends", "family", "private"] as const) {
      await feed.createPost(author, { body: `for ${audience}`, audience });
    }
    expect((await bodies(author)).sort()).toEqual(["for family", "for friends", "for private", "for public"]);
    expect((await bodies(relative)).sort()).toEqual(["for family", "for friends", "for public"]);
    expect((await bodies(friend)).sort()).toEqual(["for friends", "for public"]);
    expect(await bodies(stranger)).toEqual([]);
    expect(await bodies(stranger, "everyone")).toContain("for public");
    expect(await bodies(stranger, "everyone")).not.toContain("for friends");
  });

  it("hides everything between people when one blocks the other", async () => {
    const [a, b] = [await person("a"), await person("b")];
    await befriend(a, b);
    await feed.createPost(a, { body: "hello from a", audience: "public" });
    const { id } = await lastPost(a);
    await people.blockPerson(a.id, b.id);
    expect(await feed.getPost(b, id)).toBeNull();
    expect(await people.findProfile(b.id, a.username)).toBeNull();
    expect(await people.searchPeople(b.id, a.username)).toEqual([]);
    expect((await people.getRelationship(a.id, b.id)).kind).toBe("blocked");
    await expect(people.sendRequest(b.id, a.id)).rejects.toThrow();
    await expect(feed.createComment(b, id, "still here")).rejects.toThrow();
  });

  it("hides posts of suspended people", async () => {
    const [author, admin, reader] = [await person("gone"), await person("admin", "admin"), await person("reader")];
    await feed.createPost(author, { body: "soon hidden", audience: "public" });
    await moderation.setSuspended(admin, author.id, true);
    expect(await bodies(reader, "everyone")).not.toContain("soon hidden");
  });

  it("protects photos like the post they are in, and strips metadata", async () => {
    const [author, friend, stranger] = [await person("photo"), await person("pal"), await person("nosy")];
    await befriend(author, friend);
    await feed.createPost(author, { body: "", audience: "friends", photo: await png() });
    const id = (await lastPost(author)).mediaId as string;
    const image = await readImage(friend, id);
    expect((await sharp(image as Buffer).metadata()).exif).toBeUndefined();
    expect(await readImage(stranger, id)).toBeNull();
    await feed.deletePost(author, (await lastPost(author)).id);
    expect(await readImage(author, id)).toBeNull();
  });

  it("rejects files that are not photos", async () => {
    const author = await person("sneaky");
    const file = new File(["<script>alert(1)</script>"], "x.png", { type: "image/png" });
    await expect(feed.createPost(author, { body: "", audience: "public", photo: file })).rejects.toThrow(/photo/);
  });
});

describe("sharing", () => {
  it("only allows public posts, and credits the original", async () => {
    const [author, sharer, friend] = [await person("origin"), await person("sharer"), await person("third")];
    await befriend(author, sharer);
    await befriend(sharer, friend);
    await feed.createPost(author, { body: "secret plan", audience: "friends" });
    const secret = await lastPost(author);
    await expect(feed.createPost(sharer, { body: "", audience: "public", sharedPostId: secret.id })).rejects.toThrow(
      /public/,
    );

    await feed.createPost(author, { body: "open plan", audience: "public" });
    await feed.createPost(sharer, { body: "look", audience: "friends", sharedPostId: (await lastPost(author)).id });
    const [seen] = (await feed.listPosts(friend, { kind: "home" })).posts;
    expect(seen?.shared?.body).toBe("open plan");
    expect(seen?.shared?.author.username).toBe(author.username);
  });
});

describe("likes and comments", () => {
  it("counts them and keeps them out of posts the person cannot see", async () => {
    const [author, friend, stranger] = [await person("liked"), await person("fan"), await person("other")];
    await befriend(author, friend);
    await feed.createPost(author, { body: "count me", audience: "friends" });
    const { id } = await lastPost(author);
    await feed.toggleLike(friend, id);
    await feed.createComment(friend, id, "lovely");
    expect(await feed.getPost(author, id)).toMatchObject({ likes: 1, liked: false, comments: 1 });
    expect(await feed.getPost(friend, id)).toMatchObject({ likes: 1, liked: true });
    await feed.toggleLike(friend, id);
    expect(await feed.getPost(author, id)).toMatchObject({ likes: 0 });
    await expect(feed.toggleLike(stranger, id)).rejects.toThrow();
    await expect(feed.createComment(stranger, id, "hi")).rejects.toThrow();
  });
});

describe("moderation", () => {
  it("keeps blocked posts away from everyone and explains why", async () => {
    const [bully, target, mod] = [await person("bully"), await person("target"), await person("mod", "moderator")];
    await befriend(bully, target);
    const outcome = await feed.createPost(bully, {
      body: "kill yourself",
      audience: "friends",
      wallOwnerId: target.id,
    });
    expect(outcome.status).toBe("rejected");
    expect(await bodies(target)).toEqual([]);
    expect((await listNotifications(target.id)).map((n) => n.type)).not.toContain("wall_post");
    expect(await moderation.listWallAsks(target.id)).toEqual([]);

    const item = await lastCase(bully);
    expect(item.signals.length).toBeGreaterThan(0);
    await moderation.appeal(bully, item.id, "it was a joke");
    await expect(moderation.appeal(bully, item.id, "again")).rejects.toThrow();
    await moderation.decideCase(mod, item.id, "removed", "Not a joke.");
    expect((await lastCase(bully)).state).toBe("removed");
    await expect(moderation.appeal(bully, item.id, "once more")).rejects.toThrow();
  });

  it("lets the owner of a wall decide on borderline messages", async () => {
    const [writer, owner, other] = [await person("writer"), await person("owner"), await person("outsider")];
    await befriend(writer, owner);
    await befriend(owner, other);
    const post = { body: "you have no friends", audience: "friends" as const, wallOwnerId: owner.id };
    expect((await feed.createPost(writer, post)).status).toBe("asking");
    const [ask] = await moderation.listWallAsks(owner.id);
    await expect(moderation.answerWallAsk(other, ask?.case.id as string, "accept")).rejects.toThrow();
    await moderation.answerWallAsk(owner, ask?.case.id as string, "accept");
    expect(await bodies(owner)).toContain(post.body);
    expect(await bodies(other)).not.toContain(post.body);
  });

  it("sends borderline threats to moderators, never to the person threatened", async () => {
    const [writer, owner] = [await person("menace"), await person("victim")];
    await befriend(writer, owner);
    const outcome = await feed.createPost(writer, {
      body: "watch your back tomorrow",
      audience: "friends",
      wallOwnerId: owner.id,
    });
    expect(outcome.status).toBe("held");
    expect(await moderation.listWallAsks(owner.id)).toEqual([]);
  });

  it("publishes what a moderator approves, and stops self-review", async () => {
    const [author, mod] = [await person("held"), await person("judge", "moderator")];
    await feed.createPost(author, { body: "you have no friends", audience: "public" });
    const item = await lastCase(author);
    await expect(moderation.decideCase(author, item.id, "approved", "")).rejects.toThrow();
    await moderation.decideCase(mod, item.id, "approved", "");
    expect(await bodies(mod, "everyone")).toContain("you have no friends");
    await expect(moderation.decideCase(mod, item.id, "removed", "")).rejects.toThrow();

    await feed.createPost(mod, { body: "watch your back", audience: "public" });
    await expect(moderation.decideCase(mod, (await lastCase(mod)).id, "approved", "")).rejects.toThrow(/own/);
  });

  it("gathers reports into one case and hides reporters from the author", async () => {
    const [author, one, two, mod] = [
      await person("reported"),
      await person("r1"),
      await person("r2"),
      await person("m", "moderator"),
    ];
    await feed.createPost(author, { body: "subtle meanness", audience: "public" });
    const { id } = await lastPost(author);
    await feed.report(one, "post", id, "It bullies or insults someone");
    await feed.report(two, "post", id, "It bullies or insults someone");
    await feed.report(two, "post", id, "again");
    const item = await lastCase(author);
    expect(await db.select().from(reports).where(eq(reports.caseId, item.id))).toHaveLength(2);
    expect(await moderation.listOwnCases(author.id)).toEqual([]);
    await moderation.decideCase(mod, item.id, "removed", "");
    expect(await bodies(one, "everyone")).not.toContain("subtle meanness");
  });

  it("applies words and sensitivity set by administrators at once", async () => {
    const [admin, mod] = [await person("root", "admin"), await person("mod2", "moderator")];
    const word = { term: "Flibbert", category: "insult", severity: 3, kind: "flag" } as const;
    await expect(moderation.addWord(mod, word)).rejects.toThrow();
    await moderation.addWord(admin, word);
    expect((await moderation.analyzeText("you flibb3rt")).verdict).toBe("block");
    await expect(moderation.addWord(admin, word)).rejects.toThrow(/already/);
    await expect(moderation.setThresholds(admin, { review: 0.9, block: 0.5 })).rejects.toThrow();
  });

  it("counts removed messages per person", async () => {
    const author = await person("repeat");
    await feed.createPost(author, { body: "kill yourself", audience: "public" });
    const [row] = await people.searchAllUsers(author.username);
    expect(row?.removed).toBe(1);
  });
});

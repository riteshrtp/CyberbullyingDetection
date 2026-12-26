/** Fills an empty development database with a small, fictional community. */
import { count } from "drizzle-orm";
import sharp from "sharp";
import type { Viewer } from "../src/server/auth";
import { bootstrap } from "../src/server/bootstrap";
import { cases, db, posts, users } from "../src/server/db";
import { env } from "../src/server/env";
import { analyzeText, appeal, listOwnCases } from "../src/server/moderation";
import { hashPassword } from "../src/server/password";
import { acceptRequest, sendRequest } from "../src/server/people";
import { createComment, createPost, report, toggleLike } from "../src/server/posts";

const PASSWORD = "kindred-demo";

if (env.NODE_ENV === "production") {
  console.error("Refusing to add demo accounts with a public password in production.");
  process.exit(1);
}
await bootstrap();
const [existing] = await db.select({ n: count() }).from(users);
if ((existing?.n ?? 0) > 1) {
  console.log("There are already people here, so nothing was added. Delete .data/kindred.db* to start over.");
} else {
  await seed();
}

async function seed() {
  const passwordHash = await hashPassword(PASSWORD);
  const person = async (username: string, displayName: string, extra: Partial<typeof users.$inferInsert> = {}) => {
    const [user] = await db
      .insert(users)
      .values({ username, displayName, email: `${username}@example.com`, passwordHash, ...extra })
      .returning();
    return user as Viewer;
  };

  const maya = await person("maya", "Maya Fernandes", {
    bio: "Plants, long walks, terrible puns.",
    employer: "City Library",
  });
  const arun = await person("arun", "Arun Mehta", { bio: "Weekend goalkeeper.", university: "Oxford Brookes" });
  const lena = await person("lena", "Lena Hoffmann", {
    bio: "Film photos and strong coffee.",
    employer: "Studio Nord",
  });
  const tomas = await person("tomas", "Tomás Rivera", { school: "Hillside High" });
  await person("priya", "Priya Nair", { university: "Hillside College" });
  await person("moderator", "Sam Okafor", { role: "moderator" });
  await person("admin_demo", "Demo Admin", { role: "admin" });

  for (const [a, b] of [
    [maya, arun],
    [maya, lena],
    [arun, lena],
    [arun, tomas],
    [maya, tomas],
  ] as const) {
    await sendRequest(a.id, b.id, a === maya && b === lena ? "family" : "friends");
    await acceptRequest(b.id, a.id, a === maya && b === lena ? "family" : "friends");
  }
  await sendRequest(tomas.id, lena.id);

  /** A simple drawn landscape, so the demo needs no real photos. */
  const picture = async (sky: string, sun: string, hills: [string, string, string]) => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="800"><rect width="1200" height="800" fill="${sky}"/><circle cx="840" cy="290" r="105" fill="${sun}"/><path d="M0 520 Q300 330 620 500 T1200 430 V800 H0Z" fill="${hills[0]}"/><path d="M0 620 Q360 470 700 610 T1200 560 V800 H0Z" fill="${hills[1]}"/><path d="M0 720 Q420 600 800 710 T1200 680 V800 H0Z" fill="${hills[2]}"/></svg>`;
    return new File([new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer())], "picture.png", {
      type: "image/png",
    });
  };

  await createPost(tomas, { body: "First week at the new job done. Tired but happy.", audience: "friends" });
  await createPost(lena, {
    body: "Morning light over the valley, worth the 5am alarm.",
    audience: "public",
    photo: await picture("#f7c9a5", "#fff0c2", ["#c58f7c", "#8a6a72", "#4b4a63"]),
  });
  await createPost(arun, {
    body: "We destroyed them 3-1 tonight! Holy shit what a game. @tomas you were amazing.",
    audience: "public",
  });
  await createPost(maya, {
    body: "Evening walk by the lake with @lena. Phone died halfway, best thing that could have happened.",
    audience: "friends",
    photo: await picture("#a9cfd6", "#fdf3c7", ["#7fa99b", "#4f7f73", "#2c5550"]),
  });

  const all = await db.select().from(posts);
  const by = (author: Viewer) => all.find((post) => post.authorId === author.id)?.id ?? "";
  for (const fan of [arun, maya, tomas]) await toggleLike(fan, by(lena));
  await toggleLike(lena, by(arun));
  await toggleLike(lena, by(maya));
  await createComment(maya, by(lena), "This is gorgeous. Print it!");
  await createComment(tomas, by(arun), "Still cannot feel my legs");
  await createPost(maya, { body: "Look at this light.", audience: "public", sharedPostId: by(lena) });

  // Messages the engine stops, so the safety pages and the queue have something to show.
  await createPost(tomas, { body: "you have no friends anyway", audience: "friends", wallOwnerId: arun.id });
  await createPost(tomas, { body: "watch your back tomorrow", audience: "friends", wallOwnerId: maya.id });
  await createComment(tomas, by(arun), "ur such a l0$er arun");
  await createComment(arun, by(arun), "you pathetic loser, same time on Sunday?");
  const joke = (await listOwnCases(arun.id))[0];
  if (joke?.state === "removed") await appeal(arun, joke.id, "Tomás and I always joke like this. He will tell you.");
  await report(maya, "post", by(arun), "It bullies or insults someone");

  // Spread the history over the last days so the overview has a shape.
  const samples = ["you are worthless", "watch your back", "go die", "you have no friends", "ugly slut", "you idiot"];
  for (let day = 13; day >= 1; day--) {
    for (let i = 0; i < ([2, 1, 3, 0, 2, 4, 1][day % 7] ?? 0); i++) {
      const body = samples[(day * 2 + i) % samples.length] as string;
      const analysis = await analyzeText(body);
      const when = new Date(Date.now() - day * 86_400_000);
      await db.insert(cases).values({
        subjectType: "post",
        subjectId: crypto.randomUUID(),
        authorId: tomas.id,
        body,
        origin: "engine",
        verdict: analysis.verdict,
        category: analysis.category,
        score: analysis.score,
        signals: analysis.signals,
        state: "removed",
        reviewedAt: analysis.verdict === "review" ? when : null,
        createdAt: when,
      });
    }
  }

  console.log(`Demo community ready. Sign in as maya, arun, lena, tomas, moderator or admin_demo.
Password for all of them: ${PASSWORD}`);
}

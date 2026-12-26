import { type Browser, expect, type Page, test } from "@playwright/test";

const PASSWORD = "kindred-demo";

async function signIn(page: Page, username: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Username or email").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/feed/);
}

const as = async (browser: Browser, username: string) => {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, username);
  return page;
};

/** Any error the browser logs, including blocked scripts, fails the test. */
test.beforeEach(({ page }) => {
  page.on("pageerror", (error) => {
    throw error;
  });
  page.on("console", (message) => {
    if (message.type() === "error" && /Content Security Policy|hydrat/i.test(message.text()))
      throw new Error(message.text());
  });
});

test("the home page explains how it reads a message", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Held for a person|Not posted/ })).toBeVisible();
  await page.getByLabel("Write a message").fill("happy birthday, see you at 5!");
  await expect(page.getByRole("heading", { name: "Posted", exact: true })).toBeVisible();
  await page.getByLabel("Write a message").fill("i will k*ll u");
  await expect(page.getByRole("heading", { name: "Not posted" })).toBeVisible();
});

test("signed-out people are sent to sign in", async ({ page }) => {
  for (const path of ["/feed", "/admin", "/settings"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login/);
  }
  await page.getByLabel("Username or email").fill("maya");
  await page.getByLabel("Password", { exact: true }).fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("do not match")).toBeVisible();
});

test("a new person can join, post a photo, add a friend and leave", async ({ page, browser }) => {
  await page.goto("/register");
  await page.getByLabel("Your name").fill("Noor Ali");
  await page.getByLabel("Username").fill("noor");
  await page.getByLabel("Email").fill("noor@example.com");
  await page.getByLabel("Password").fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Use at least 10 characters.")).toBeVisible();
  await expect(page.getByLabel("Your name")).toHaveValue("Noor Ali");
  await page.getByLabel("Password").fill("a-long-enough-one");
  await page.getByLabel("I am 13 or older").check();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/feed/);

  await page.getByRole("textbox").fill("Hello everyone, first photo!");
  await page.getByLabel("Share with").selectOption("public");
  const pixel = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  await page
    .locator("input[type=file]")
    .setInputFiles({ name: "p.png", mimeType: "image/png", buffer: Buffer.from(pixel, "base64") });
  await page.getByRole("button", { name: "Post", exact: true }).click();
  const post = page.getByRole("article").filter({ hasText: "first photo!" });
  await expect(post).toBeVisible();
  await expect
    .poll(() => post.locator("img[alt='Shared by Noor Ali']").evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);

  await page.goto("/friends?view=find&q=priya");
  await page.locator("main").getByRole("button", { name: "Add friend" }).click();
  await expect(page.locator("main").getByRole("button", { name: "Cancel request" })).toBeVisible();
  const priya = await as(browser, "priya");
  await priya.goto("/friends?view=requests");
  await priya.getByRole("button", { name: "Accept", exact: true }).click();
  await priya.goto("/friends");
  await expect(priya.locator("main").getByText("Noor Ali")).toBeVisible();

  await page.goto("/settings");
  await page.getByLabel("Enter your password to confirm").fill("a-long-enough-one");
  await page.getByRole("button", { name: "Delete my account for good" }).click();
  await expect(page).toHaveURL("/");
  await priya.goto("/feed?view=everyone");
  await expect(priya.getByText("first photo!")).toHaveCount(0);
});

test("abuse is stopped, explained, appealed and decided", async ({ page, browser }) => {
  await signIn(page, "lena");
  await page.getByRole("textbox").fill("you are a pathetic l0ser");
  await expect(page.getByText("This will not be posted as written.")).toBeVisible();
  await page.getByRole("button", { name: "Post", exact: true }).click();
  await expect(page.getByText("Not posted.")).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveValue("you are a pathetic l0ser");
  await page.getByRole("link", { name: "See why" }).click();
  await page.getByText("Ask a moderator to look again").click();
  await page.getByLabel("What should they know?").fill("Quoting a film.");
  await page.getByRole("button", { name: "Send appeal" }).click();
  await expect(page.getByText("Appeal sent")).toBeVisible();

  const moderator = await as(browser, "moderator");
  await moderator.goto("/admin/queue");
  const item = moderator.getByRole("listitem").filter({ hasText: "Quoting a film." });
  await item.getByLabel("Note to the author").fill("Fine in context.");
  await item.getByRole("button", { name: "Let it be shown" }).click();
  await expect(item).toHaveCount(0);

  await page.goto("/safety");
  await expect(page.getByText("Posted after a check")).toBeVisible();
  await expect(page.getByText("Fine in context.")).toBeVisible();
});

test("people decide about messages on their own wall", async ({ page }) => {
  await signIn(page, "arun");
  await page.goto("/safety");
  const ask = page.getByRole("listitem").filter({ hasText: "Tomás Rivera" });
  await expect(ask.getByText("you have no friends anyway")).toBeHidden();
  await ask.getByText("Show the message").click();
  await expect(ask.getByText("you have no friends anyway")).toBeVisible();
  await ask.getByRole("button", { name: "Decline" }).click();
  await expect(page.getByRole("heading", { name: "Written to you" })).toHaveCount(0);
});

test("likes, comments and reports work from the feed", async ({ page }) => {
  await signIn(page, "maya");
  const post = page.getByRole("article").filter({ hasText: "Morning light" }).last();
  const like = post.getByRole("button", { name: /^Like/ });
  const before = await like.getAttribute("aria-pressed");
  await like.click();
  await expect(like).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true");
  await post.getByRole("link", { name: /^Comments/ }).click();
  await page.getByRole("textbox", { name: "Write a comment" }).fill("Sunday plans?");
  await page.getByRole("button", { name: "Send", exact: true }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Sunday plans?" })).toBeVisible();
  await page.getByLabel("More options").click();
  await page.getByRole("button", { name: "Report" }).first().click();
  await page.getByLabel("It shares something private").check();
  await page.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("A moderator will look at it.")).toBeVisible();
});

test("members cannot open moderation pages, and moderators cannot edit words", async ({ page, browser }) => {
  await signIn(page, "maya");
  await page.goto("/admin/people");
  await expect(page.getByRole("heading", { name: "There is nothing here" })).toBeVisible();
  const moderator = await as(browser, "moderator");
  await moderator.goto("/admin/words");
  await expect(moderator.getByRole("heading", { name: "There is nothing here" })).toBeVisible();
});

test("administrators can add a word and try it", async ({ page }) => {
  await signIn(page, "admin_demo");
  await page.goto("/admin/words");
  await page.getByLabel("Word or phrase").fill("snorkface");
  await page.getByLabel("How serious").selectOption("3");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByText("Added “snorkface”.")).toBeVisible();
  await page.getByLabel("Message to test").fill("you sn0rkface");
  await expect(page.getByText("Would be blocked")).toBeVisible();
});

test("pages fit a phone without sideways scrolling", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(await fits()).toBe(true);
  await signIn(page, "admin_demo");
  for (const path of [
    "/feed?view=everyone",
    "/friends?view=find",
    "/safety",
    "/settings",
    "/u/maya",
    "/admin",
    "/admin/queue",
    "/admin/words",
    "/admin/people",
  ]) {
    await page.goto(path);
    expect(await fits(), path).toBe(true);
  }
});

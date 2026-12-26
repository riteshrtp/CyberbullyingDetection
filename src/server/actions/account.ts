"use server";

import { and, eq, ne, or } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  checkCredentials,
  createReset,
  endAllSessions,
  endSession,
  requireViewer,
  resetPassword,
  startSession,
} from "../auth";
import { db, media, users } from "../db";
import { env } from "../env";
import { UserError } from "../errors";
import { sendMail } from "../mail";
import { deleteImage, saveImage } from "../media";
import { analyzeText } from "../moderation";
import { hashPassword } from "../password";
import { clientAddress, withinLimit } from "../rate-limit";
import { attempt, type FormState, fieldErrors } from "./result";

const password = z
  .string()
  .min(10, "Use at least 10 characters.")
  .max(200, "That is too long.")
  .refine((value) => new Set(value).size >= 5, "Use a wider mix of characters.");
const displayName = z.string().trim().min(1, "Enter your name.").max(60, "Keep it under 60 characters.");
const email = z.email("Enter an email address like name@example.com.").trim().toLowerCase();

const text = (form: FormData, name: string) => String(form.get(name) ?? "");

async function requireKindText(value: string, field: string) {
  if ((await analyzeText(value)).verdict !== "allow") {
    throw new UserError(`Your ${field} contains words that could hurt someone. Please rephrase it.`);
  }
}

export async function register(_: FormState, form: FormData): Promise<FormState> {
  const values = {
    displayName: text(form, "displayName"),
    username: text(form, "username"),
    email: text(form, "email"),
  };
  const parsed = z
    .object({
      displayName,
      username: z
        .string()
        .trim()
        .toLowerCase()
        .regex(/^[a-z0-9_]{3,24}$/, "Use 3 to 24 letters, numbers or underscores."),
      email,
      password,
      age: z.literal("on", "You need to be 13 or older to join."),
    })
    .safeParse({ ...values, password: text(form, "password"), age: form.get("age") });
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };

  const result = await attempt(async (): Promise<FormState | undefined> => {
    const data = parsed.data;
    const address = await clientAddress();
    if (address && !(await withinLimit(`register:${address}`, 10, 3600))) {
      throw new UserError("Too many new accounts from this network. Try again in an hour.");
    }
    const taken = await db.query.users.findFirst({
      where: or(eq(users.username, data.username), eq(users.email, data.email)),
    });
    if (taken) {
      return taken.email === data.email
        ? { errors: { email: "There is already an account with this email. Try signing in." }, values }
        : { errors: { username: "That username is taken." }, values };
    }
    await requireKindText(data.displayName, "name");
    await requireKindText(data.username.replaceAll("_", " "), "username");
    const [user] = await db
      .insert(users)
      .values({
        displayName: data.displayName,
        username: data.username,
        email: data.email,
        passwordHash: await hashPassword(data.password),
      })
      .returning();
    if (user) await startSession(user.id);
  });
  if (result.ok) redirect("/feed");
  return { ...result, values };
}

export async function login(_: FormState, form: FormData): Promise<FormState> {
  const name = text(form, "login").trim().toLowerCase();
  const values = { login: name };
  if (!name || !text(form, "password")) return { message: "Enter your username and password.", values };
  const result = await attempt(async () => {
    const address = await clientAddress();
    const allowed =
      (await withinLimit(`login:${name}`, 10, 900)) &&
      (!address || (await withinLimit(`login-ip:${address}`, 50, 900)));
    if (!allowed) throw new UserError("Too many attempts. Wait 15 minutes, or reset your password.");
    const user = await checkCredentials(name, text(form, "password"));
    if (!user) throw new UserError("That username and password do not match.");
    if (user.suspendedAt) throw new UserError("This account is suspended. Contact a moderator to talk about it.");
    await startSession(user.id);
  });
  if (result.ok) redirect("/feed");
  return { ...result, values };
}

export async function logout() {
  await endSession();
  redirect("/");
}

export async function requestReset(_: FormState, form: FormData): Promise<FormState> {
  const parsed = email.safeParse(text(form, "email"));
  if (!parsed.success) return { errors: { email: "Enter an email address like name@example.com." } };
  return attempt(async () => {
    if (await withinLimit(`reset:${parsed.data}`, 3, 3600)) {
      const reset = await createReset(parsed.data);
      if (reset) {
        const link = `${env.APP_URL}/reset-password?token=${reset.token}`;
        await sendMail({
          to: reset.user.email,
          subject: "Reset your Kindred password",
          text: `Hi ${reset.user.displayName},\n\nChoose a new password here. The link works once, for 30 minutes:\n${link}\n\nIf you did not ask for this, you can ignore it.`,
        });
      }
    }
    // The same answer either way, so this form cannot be used to find out who has an account.
    return { ok: true, message: "If that email has an account, a reset link is on its way." };
  });
}

export async function finishReset(_: FormState, form: FormData): Promise<FormState> {
  const parsed = password.safeParse(text(form, "password"));
  if (!parsed.success) return { errors: { password: parsed.error.issues[0]?.message ?? "" } };
  const result = await attempt(async () => {
    if (!(await resetPassword(text(form, "token"), parsed.data))) {
      throw new UserError("This link has expired or was already used. Ask for a new one.");
    }
  });
  if (result.ok) redirect("/login?reset=done");
  return result;
}

export async function updateProfile(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const short = z.string().trim().max(80, "Keep it under 80 characters.");
  const values = Object.fromEntries(
    ["displayName", "bio", "school", "university", "employer"].map((name) => [name, text(form, name)]),
  );
  const parsed = z
    .object({
      displayName,
      bio: z.string().trim().max(280, "Keep it under 280 characters."),
      school: short,
      university: short,
      employer: short,
    })
    .safeParse(values);
  if (!parsed.success) return { errors: fieldErrors(parsed.error), values };
  const result = await attempt(async () => {
    await requireKindText(parsed.data.displayName, "name");
    await requireKindText(parsed.data.bio, "bio");
    for (const field of ["school", "university", "employer"] as const) await requireKindText(parsed.data[field], field);
    await db.update(users).set(parsed.data).where(eq(users.id, viewer.id));
    const photo = form.get("avatar");
    if (photo instanceof File && photo.size > 0) {
      const avatarId = await saveImage(viewer.id, photo, "avatar");
      await db.update(users).set({ avatarId }).where(eq(users.id, viewer.id));
      if (viewer.avatarId) await deleteImage(viewer.avatarId);
    }
    revalidatePath("/", "layout");
    return { ok: true, message: "Profile saved." };
  });
  return result.ok ? result : { ...result, values };
}

export async function changeEmail(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const parsed = email.safeParse(text(form, "email"));
  if (!parsed.success) return { errors: { email: "Enter an email address like name@example.com." } };
  return attempt(async () => {
    await requirePassword(viewer.id, viewer.username, text(form, "password"));
    const taken = await db.query.users.findFirst({ where: and(eq(users.email, parsed.data), ne(users.id, viewer.id)) });
    if (taken) throw new UserError("Another account uses that email.");
    await db.update(users).set({ email: parsed.data }).where(eq(users.id, viewer.id));
    revalidatePath("/settings");
    return { ok: true, message: "Email saved." };
  });
}

async function requirePassword(id: string, username: string, value: string) {
  if (!(await withinLimit(`password:${id}`, 10, 900))) throw new UserError("Too many attempts. Wait 15 minutes.");
  if (!(await checkCredentials(username, value))) throw new UserError("Your current password is not right.");
}

export async function changePassword(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const parsed = password.safeParse(text(form, "password"));
  if (!parsed.success) return { errors: { password: parsed.error.issues[0]?.message ?? "" } };
  return attempt(async () => {
    await requirePassword(viewer.id, viewer.username, text(form, "current"));
    await db
      .update(users)
      .set({ passwordHash: await hashPassword(parsed.data) })
      .where(eq(users.id, viewer.id));
    await endAllSessions(viewer.id);
    await startSession(viewer.id);
    return { ok: true, message: "Password changed. Other devices have been signed out." };
  });
}

export async function deleteAccount(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const result = await attempt(async () => {
    await requirePassword(viewer.id, viewer.username, text(form, "password"));
    if (viewer.role === "admin") {
      const other = await db.query.users.findFirst({ where: and(eq(users.role, "admin"), ne(users.id, viewer.id)) });
      if (!other) throw new UserError("You are the only administrator. Make someone else one first.");
    }
    const files = await db.query.media.findMany({ where: eq(media.ownerId, viewer.id) });
    await endSession();
    await db.delete(users).where(eq(users.id, viewer.id));
    await Promise.all(files.map((file) => deleteImage(file.id)));
  });
  if (result.ok) redirect("/");
  return result;
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Analysis } from "../../moderation/types";
import { requireViewer } from "../auth";
import { AUDIENCES, CIRCLES } from "../db/schema";
import { UserError } from "../errors";
import { answerWallAsk, appeal } from "../moderation";
import { markAllRead } from "../notify";
import * as people from "../people";
import * as posts from "../posts";
import { attempt, type FormState } from "./result";

const id = z.uuid();
const optionalId = z.preprocess((value) => value || undefined, id.optional());
const refresh = () => revalidatePath("/", "layout");

export type ComposeState = FormState & { status?: posts.Outcome["status"]; analysis?: Analysis; at?: number };

export async function publishPost(_: ComposeState, form: FormData): Promise<ComposeState> {
  const viewer = await requireViewer();
  return attempt(async () => {
    const photo = form.get("photo");
    const outcome = await posts.createPost(viewer, {
      body: String(form.get("body") ?? ""),
      audience: z.enum(AUDIENCES).catch("friends").parse(form.get("audience")),
      photo: photo instanceof File && photo.size > 0 ? photo : null,
      wallOwnerId: optionalId.parse(form.get("wallOwnerId")),
      sharedPostId: optionalId.parse(form.get("sharedPostId")),
    });
    refresh();
    return { ok: true, at: Date.now(), ...outcome };
  });
}

export async function publishComment(_: ComposeState, form: FormData): Promise<ComposeState> {
  const viewer = await requireViewer();
  return attempt(async () => {
    const outcome = await posts.createComment(viewer, id.parse(form.get("postId")), String(form.get("body") ?? ""));
    refresh();
    return { ok: true, at: Date.now(), ...outcome };
  });
}

/** For buttons: run, refresh what is on screen, and hand back a message if it failed. */
async function act(run: (viewerId: Awaited<ReturnType<typeof requireViewer>>) => Promise<unknown>): Promise<FormState> {
  const viewer = await requireViewer();
  return attempt(async () => {
    await run(viewer);
    refresh();
    return { ok: true };
  });
}

export const likePost = async (postId: string) => act((viewer) => posts.toggleLike(viewer, id.parse(postId)));
export const removePost = async (postId: string) => act((viewer) => posts.deletePost(viewer, id.parse(postId)));
export const removeComment = async (commentId: string) =>
  act((viewer) => posts.deleteComment(viewer, id.parse(commentId)));

export async function reportContent(_: FormState, form: FormData): Promise<FormState> {
  const viewer = await requireViewer();
  const reason = String(form.get("reason") ?? "").trim();
  if (!reason) return { ok: false, message: "Choose what is wrong." };
  return attempt(async () => {
    await posts.report(
      viewer,
      z.enum(["post", "comment"]).parse(form.get("type")),
      id.parse(form.get("id")),
      reason.slice(0, 300),
    );
    return { ok: true, message: "Thank you. A moderator will look at it. The author will not know who reported it." };
  });
}

const circleOf = (value: unknown) => z.enum(CIRCLES).catch("friends").parse(value);

export const sendRequest = async (otherId: string) => act((viewer) => people.sendRequest(viewer.id, id.parse(otherId)));
export const acceptRequest = async (otherId: string, circle: string) =>
  act((viewer) => people.acceptRequest(viewer.id, id.parse(otherId), circleOf(circle)));
export const dropRequest = async (otherId: string) => act((viewer) => people.dropRequest(viewer.id, id.parse(otherId)));
export const removeFriend = async (otherId: string) =>
  act((viewer) => people.removeFriend(viewer.id, id.parse(otherId)));
export const setCircle = async (otherId: string, circle: string) =>
  act((viewer) => people.setCircle(viewer.id, id.parse(otherId), circleOf(circle)));
export const blockPerson = async (otherId: string) => act((viewer) => people.blockPerson(viewer.id, id.parse(otherId)));
export const unblockPerson = async (otherId: string) =>
  act((viewer) => people.unblockPerson(viewer.id, id.parse(otherId)));

export const answerAsk = async (caseId: string, answer: string) =>
  act((viewer) => answerWallAsk(viewer, id.parse(caseId), z.enum(["accept", "decline", "report"]).parse(answer)));

export async function sendAppeal(_: FormState, form: FormData): Promise<FormState> {
  const message = String(form.get("message") ?? "").trim();
  if (message.length > 500) return { ok: false, message: "Keep it under 500 characters." };
  return act(async (viewer) => {
    if (!message) throw new UserError("Tell the moderator what they should know.");
    await appeal(viewer, id.parse(form.get("caseId")), message);
  });
}

export async function readNotifications() {
  const viewer = await requireViewer();
  await markAllRead(viewer.id);
  revalidatePath("/", "layout");
  redirect("/notifications");
}

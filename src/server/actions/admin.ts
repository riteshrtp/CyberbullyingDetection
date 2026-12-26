"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { CATEGORIES } from "../../moderation/types";
import { requireAdmin, requireModerator } from "../auth";
import { ROLES } from "../db/schema";
import * as moderation from "../moderation";
import { attempt, type FormState, fieldErrors } from "./result";

const id = z.uuid();

export async function decide(_: FormState, form: FormData): Promise<FormState> {
  const moderator = await requireModerator();
  return attempt(async () => {
    await moderation.decideCase(
      moderator,
      id.parse(form.get("caseId")),
      z.enum(["approved", "removed"]).parse(form.get("decision")),
      String(form.get("note") ?? "")
        .trim()
        .slice(0, 500),
    );
    revalidatePath("/", "layout");
    return { ok: true };
  });
}

export async function addWord(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const parsed = z
    .object({
      term: z
        .string()
        .trim()
        .min(2, "Use at least 2 characters.")
        .max(60, "Keep it under 60 characters.")
        .regex(/^[\p{L}\p{M}' -]+$/u, "Use plain letters. Disguised spellings are matched automatically."),
      category: z.enum(CATEGORIES),
      severity: z.coerce.number().pipe(z.union([z.literal(1), z.literal(2), z.literal(3)])),
      kind: z.enum(["flag", "allow"]),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  return attempt(async () => {
    await moderation.addWord(admin, parsed.data);
    revalidatePath("/admin/words");
    return { ok: true, message: `Added “${parsed.data.term.toLowerCase()}”.` };
  });
}

export async function removeWord(wordId: string): Promise<FormState> {
  const admin = await requireAdmin();
  return attempt(async () => {
    await moderation.removeWord(admin, id.parse(wordId));
    revalidatePath("/admin/words");
    return { ok: true };
  });
}

export async function saveThresholds(_: FormState, form: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const percent = z.coerce.number().int().min(10).max(99);
  const parsed = z.object({ review: percent, block: percent }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "Use whole numbers from 10 to 99." };
  return attempt(async () => {
    await moderation.setThresholds(admin, { review: parsed.data.review / 100, block: parsed.data.block / 100 });
    revalidatePath("/admin/words");
    return { ok: true, message: "Sensitivity saved." };
  });
}

export async function changeRole(userId: string, role: string): Promise<FormState> {
  const admin = await requireAdmin();
  return attempt(async () => {
    await moderation.setRole(admin, id.parse(userId), z.enum(ROLES).parse(role));
    revalidatePath("/admin/people");
    return { ok: true };
  });
}

export async function changeSuspension(userId: string, suspended: boolean): Promise<FormState> {
  const moderator = await requireModerator();
  return attempt(async () => {
    await moderation.setSuspended(moderator, id.parse(userId), Boolean(suspended));
    revalidatePath("/admin/people");
    return { ok: true };
  });
}

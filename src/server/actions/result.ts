import { unstable_rethrow } from "next/navigation";
import type { z } from "zod";
import { UserError } from "../errors";

export type FormState = {
  ok?: boolean;
  message?: string;
  /** What went wrong, per field. */
  errors?: Record<string, string>;
  /** Text to put back in the form after an error. */
  values?: Record<string, string>;
};

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[String(issue.path[0] ?? "form")] ??= issue.message;
  return errors;
}

/** Runs an action. Expected problems become a message; anything else is logged and kept vague. */
export async function attempt<T extends FormState>(run: () => Promise<T | undefined>): Promise<T | FormState> {
  try {
    return (await run()) ?? { ok: true };
  } catch (error) {
    unstable_rethrow(error);
    if (error instanceof UserError) return { ok: false, message: error.message };
    console.error(error);
    return { ok: false, message: "Something went wrong on our side. Please try again." };
  }
}

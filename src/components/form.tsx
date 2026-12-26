"use client";

import { type ReactNode, useActionState } from "react";
import type { FormState } from "@/server/actions/result";
import { Notice } from "./ui";

/** A form bound to a server action. Children receive its latest state. */
export function ActionForm({
  action,
  submit,
  pendingLabel = "Saving…",
  submitClass = "btn btn-primary",
  className = "space-y-4",
  hideOnSuccess,
  children,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submit: string;
  pendingLabel?: string;
  submitClass?: string;
  className?: string;
  hideOnSuccess?: boolean;
  children?: (state: FormState) => ReactNode;
}) {
  const [state, run, pending] = useActionState(action, {});
  const note = state.message && <Notice tone={state.ok ? "good" : "bad"}>{state.message}</Notice>;
  if (hideOnSuccess && state.ok) return note;
  return (
    <form action={run} className={className} noValidate>
      {children?.(state)}
      {note}
      <button type="submit" disabled={pending} className={submitClass}>
        {pending ? pendingLabel : submit}
      </button>
    </form>
  );
}

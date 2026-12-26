"use client";

import { useActionState, useId, useRef } from "react";
import type { FormState } from "@/server/actions/result";
import { reportContent } from "@/server/actions/social";
import { Notice } from "./ui";

const REASONS = [
  "It bullies or insults someone",
  "It threatens someone",
  "It encourages self-harm",
  "It attacks people for who they are",
  "It shares something private",
  "The photo is upsetting or not okay",
];

export function ReportDialog({ type, id, className }: { type: "post" | "comment"; id: string; className?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [state, action, pending] = useActionState<FormState, FormData>(reportContent, {});
  return (
    <>
      <button type="button" className={className} onClick={() => dialog.current?.showModal()}>
        Report
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={title}
        className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl bg-surface p-6 text-left text-ink"
      >
        <h2 id={title} className="mb-4 text-xl">
          What is wrong with this {type}?
        </h2>
        {state.ok ? (
          <Notice tone="good">{state.message}</Notice>
        ) : (
          <form action={action} id={`${title}-form`} className="space-y-1">
            <input type="hidden" name="type" value={type} />
            <input type="hidden" name="id" value={id} />
            {REASONS.map((reason) => (
              <label key={reason} className="flex min-h-11 items-center gap-3 rounded-lg px-2 hover:bg-sunken">
                <input type="radio" name="reason" value={reason} required className="size-4 accent-primary" />
                {reason}
              </label>
            ))}
            {state.message && <Notice tone="bad">{state.message}</Notice>}
          </form>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn btn-quiet" onClick={() => dialog.current?.close()}>
            {state.ok ? "Close" : "Cancel"}
          </button>
          {!state.ok && (
            <button type="submit" form={`${title}-form`} disabled={pending} className="btn btn-primary">
              Send report
            </button>
          )}
        </div>
      </dialog>
    </>
  );
}

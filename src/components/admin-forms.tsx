"use client";

import { useActionState, useState } from "react";
import { CATEGORIES, CATEGORY_LABELS, type Thresholds } from "@/moderation/types";
import { addWord, decide, saveThresholds } from "@/server/actions/admin";
import type { FormState } from "@/server/actions/result";
import { ActionForm } from "./form";
import { Reading, reasonsOf } from "./reading";
import { Field, Notice } from "./ui";
import { useCheck } from "./use-check";

export function DecisionForm({ caseId }: { caseId: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(decide, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="caseId" value={caseId} />
      <input
        name="note"
        maxLength={500}
        placeholder="Note to the author (optional)"
        aria-label="Note to the author"
        className="field"
      />
      {state.message && <Notice tone="bad">{state.message}</Notice>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" name="decision" value="removed" disabled={pending} className="btn btn-danger">
          Keep it off Kindred
        </button>
        <button type="submit" name="decision" value="approved" disabled={pending} className="btn btn-primary">
          Let it be shown
        </button>
      </div>
    </form>
  );
}

const SELECT = "field";

export function WordForm() {
  const [kind, setKind] = useState("flag");
  return (
    <ActionForm action={addWord} submit="Add">
      {({ errors }) => (
        <>
          <Field label="Word or phrase" name="term" error={errors?.term} autoComplete="off" required />
          <label className="block text-sm font-semibold">
            What to do with it
            <select
              name="kind"
              value={kind}
              onChange={(e) => setKind(e.target.value)}
              className={`${SELECT} mt-1.5 font-normal`}
            >
              <option value="flag">Watch for it</option>
              <option value="allow">Never flag it</option>
            </select>
          </label>
          <div className={kind === "allow" ? "hidden" : "space-y-4"}>
            <label className="block text-sm font-semibold">
              Kind of harm
              <select name="category" defaultValue="insult" className={`${SELECT} mt-1.5 font-normal`}>
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {CATEGORY_LABELS[category]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-semibold">
              How serious
              <select name="severity" defaultValue="2" className={`${SELECT} mt-1.5 font-normal`}>
                <option value="1">Crude, rarely hurtful alone</option>
                <option value="2">Hurtful when aimed at someone</option>
                <option value="3">Always serious, like a slur</option>
              </select>
            </label>
          </div>
        </>
      )}
    </ActionForm>
  );
}

export function ThresholdForm({ value }: { value: Thresholds }) {
  return (
    <ActionForm action={saveThresholds} submit="Save sensitivity">
      {() => (
        <div className="grid grid-cols-2 gap-4">
          <Field
            label="Hold at score"
            name="review"
            type="number"
            min={10}
            max={99}
            defaultValue={Math.round(value.review * 100)}
          />
          <Field
            label="Block at score"
            name="block"
            type="number"
            min={10}
            max={99}
            defaultValue={Math.round(value.block * 100)}
          />
        </div>
      )}
    </ActionForm>
  );
}

const RESULT = { allow: "Would be posted", review: "Would be held", block: "Would be blocked" };

export function TryIt() {
  const [text, setText] = useState("");
  const check = useCheck(text);
  return (
    <div className="space-y-3">
      <textarea
        value={text}
        onChange={(event) => setText(event.target.value)}
        rows={2}
        maxLength={2000}
        aria-label="Message to test"
        placeholder="Type a message to see what would happen to it"
        className="field"
      />
      {check && (
        <div className="space-y-2 rounded-xl bg-sunken p-4" aria-live="polite">
          <p className="font-semibold">
            {RESULT[check.analysis.verdict]} · score {Math.round(check.analysis.score * 100)}
          </p>
          <Reading text={check.text} signals={check.analysis.signals} />
          <ul className="text-sm text-muted">
            {check.analysis.signals.map((signal) => (
              <li key={`${signal.source}${signal.start}${signal.reason}`}>
                {Math.round(signal.weight * 100)} · {signal.reason} ({signal.source})
              </li>
            ))}
          </ul>
          {reasonsOf(check.analysis.signals).length === 0 && <p className="text-sm text-muted">Nothing stood out.</p>}
        </div>
      )}
    </div>
  );
}

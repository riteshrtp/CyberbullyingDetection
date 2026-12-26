"use client";

import { useState } from "react";
import { CATEGORY_LABELS, type Verdict } from "@/moderation/types";
import { Reading, reasonsOf } from "./reading";
import { SupportNote } from "./support";
import { useCheck } from "./use-check";

const EXAMPLES = [
  "you have no friends",
  "ur such a l0$er, just quit",
  "we destroyed you guys 3-1, great match!",
  "holy shit you were amazing tonight",
];

const VERDICTS: Record<Verdict, { title: string; detail: string; tone: string }> = {
  allow: { title: "Posted", detail: "Nothing here is aimed at hurting someone.", tone: "bg-primary-soft" },
  review: {
    title: "Held for a person",
    detail: "It might hurt, so someone checks before it appears.",
    tone: "bg-warn-soft",
  },
  block: { title: "Not posted", detail: "The author sees why, and can rephrase or appeal.", tone: "bg-danger-soft" },
};

export function Demo() {
  const [text, setText] = useState(EXAMPLES[0] ?? "");
  const check = useCheck(text);
  const verdict = check && VERDICTS[check.analysis.verdict];
  const reasons = check ? reasonsOf(check.analysis.signals) : [];
  return (
    <section aria-label="Try it" className="card overflow-hidden shadow-xl shadow-primary/5">
      <label htmlFor="demo" className="block px-5 pt-5 text-sm font-semibold">
        Write a message
      </label>
      <textarea
        id="demo"
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={300}
        rows={2}
        className="w-full resize-none bg-transparent px-5 py-3 font-display text-2xl leading-snug outline-none sm:text-3xl"
      />
      <div className="flex flex-wrap gap-2 px-5 pb-5">
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            aria-pressed={text === example}
            onClick={() => setText(example)}
            className="min-h-9 rounded-full border border-line px-3 text-left text-sm text-muted hover:border-control hover:text-ink aria-pressed:border-primary aria-pressed:text-ink"
          >
            {example}
          </button>
        ))}
      </div>
      <div
        aria-live="polite"
        className={`min-h-44 space-y-3 px-5 py-5 transition-colors ${verdict?.tone ?? "bg-sunken"}`}
      >
        {check && verdict ? (
          <>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4">
              <h2 className="text-2xl">{verdict.title}</h2>
              <p className="text-sm tabular-nums">
                {check.analysis.category && `${CATEGORY_LABELS[check.analysis.category]} · `}
                score {Math.round(check.analysis.score * 100)} of 100
              </p>
            </div>
            <p>{verdict.detail}</p>
            {reasons.length > 0 && (
              <div className="rounded-xl bg-surface px-4 py-3">
                <Reading text={check.text} signals={check.analysis.signals} />
                <p className="mt-2 text-sm text-muted">{reasons.join(" · ")}</p>
              </div>
            )}
            {check.analysis.offerSupport && <SupportNote />}
          </>
        ) : (
          <p className="text-muted">{text.trim() ? "Reading…" : "Type something, or pick an example."}</p>
        )}
      </div>
    </section>
  );
}

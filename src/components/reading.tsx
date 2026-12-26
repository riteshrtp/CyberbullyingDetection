import type { Signal } from "@/moderation/types";

/** Shows a message with the parts that affected its score marked where they were typed. */
export function Reading({
  text,
  signals,
}: {
  text: string;
  signals: Pick<Signal, "start" | "end" | "weight" | "reason">[];
}) {
  const parts: { text: string; signal?: (typeof signals)[number] }[] = [];
  let at = 0;
  for (const signal of [...signals].filter((s) => s.weight >= 0.2).sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (signal.start < at || signal.end <= signal.start) continue;
    parts.push({ text: text.slice(at, signal.start) }, { text: text.slice(signal.start, signal.end), signal });
    at = signal.end;
  }
  parts.push({ text: text.slice(at) });
  return (
    <p className="break-words whitespace-pre-wrap">
      {parts.map(({ text: part, signal }, index) =>
        signal ? (
          <mark
            // biome-ignore lint/suspicious/noArrayIndexKey: parts never reorder
            key={index}
            title={signal.reason}
            className={`rounded-sm px-0.5 text-ink underline decoration-2 underline-offset-4 ${
              signal.weight >= 0.6 ? "bg-danger-soft decoration-danger" : "bg-warn-soft decoration-warn"
            }`}
          >
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </p>
  );
}

/** The distinct reasons behind a score, strongest first. */
export function reasonsOf(signals: Pick<Signal, "weight" | "reason">[]) {
  return [...new Set(signals.filter((s) => s.weight >= 0.2).map((s) => s.reason))].slice(0, 3);
}

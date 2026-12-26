import { X } from "lucide-react";
import { ActionButton } from "@/components/action-button";
import { ThresholdForm, TryIt, WordForm } from "@/components/admin-forms";
import { CATEGORIES, CATEGORY_LABELS } from "@/moderation/types";
import { removeWord } from "@/server/actions/admin";
import { requireAdmin } from "@/server/auth";
import type { LexiconRow } from "@/server/db";
import { getThresholds, listLexicon } from "@/server/moderation";

function Words({ title, words }: { title: string; words: LexiconRow[] }) {
  if (!words.length) return null;
  return (
    <details className="card p-4">
      <summary className="font-semibold">
        {title} <span className="font-normal text-muted">({words.length})</span>
      </summary>
      <ul className="mt-3 flex flex-wrap gap-2">
        {words.map((word) => (
          <li key={word.id} className="flex items-center rounded-full border border-line pl-3 text-sm">
            {word.term}
            <ActionButton
              action={removeWord.bind(null, word.id)}
              aria-label={`Remove ${word.term}`}
              className="grid size-9 place-items-center rounded-full text-muted hover:text-danger"
            >
              <X size={15} />
            </ActionButton>
          </li>
        ))}
      </ul>
    </details>
  );
}

export default async function WordsPage() {
  await requireAdmin();
  const [words, thresholds] = await Promise.all([listLexicon(""), getThresholds()]);
  const flagged = words.filter((word) => word.kind === "flag");
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-5">
        <section className="card p-5">
          <h2 className="mb-3 text-lg">Try a message</h2>
          <TryIt />
        </section>
        <section className="space-y-3">
          <h2 className="text-lg">Word list</h2>
          <p className="text-muted">
            Words are one of three things the engine looks at. Disguised spellings such as “l0ser” or “l*ser” are
            matched for you.
          </p>
          {CATEGORIES.map((category) => (
            <Words
              key={category}
              title={CATEGORY_LABELS[category]}
              words={flagged.filter((word) => word.category === category)}
            />
          ))}
          <Words title="Never flagged" words={words.filter((word) => word.kind === "allow")} />
        </section>
      </div>
      <div className="space-y-5">
        <section className="card p-5">
          <h2 className="mb-3 text-lg">Add a word</h2>
          <WordForm />
        </section>
        <section className="card p-5">
          <h2 className="mb-1 text-lg">Sensitivity</h2>
          <p className="mb-4 text-sm text-muted">Lower numbers stop more messages, including more harmless ones.</p>
          <ThresholdForm value={thresholds} />
        </section>
      </div>
    </div>
  );
}

import Link from "next/link";
import { DecisionForm } from "@/components/admin-forms";
import { Reading, reasonsOf } from "@/components/reading";
import { Avatar, Empty, Time } from "@/components/ui";
import { CATEGORY_LABELS } from "@/moderation/types";
import { requireModerator } from "@/server/auth";
import { listCases } from "@/server/moderation";

export default async function QueuePage({ searchParams }: PageProps<"/admin/queue">) {
  const viewer = await requireModerator();
  const decided = (await searchParams).view === "decided";
  const items = await listCases(decided ? "decided" : "open");
  return (
    <>
      <p className="mb-4 text-muted">
        {decided ? "Recent decisions. " : "Threats and self-harm come first, then the most reported, then the oldest. "}
        <Link href={decided ? "/admin/queue" : "/admin/queue?view=decided"} className="link">
          {decided ? "Back to the queue" : "See past decisions"}
        </Link>
      </p>
      {items.length === 0 ? (
        <Empty title={decided ? "No decisions yet" : "The queue is clear"} />
      ) : (
        <ul className="space-y-4">
          {items.map(({ case: item, author, recipient, reviewer, reasons }) => (
            <li key={item.id} className="card grid gap-5 p-5 lg:grid-cols-[1fr_18rem]">
              <div className="min-w-0 space-y-3">
                <div className="flex items-center gap-3">
                  <Avatar person={author} size={36} />
                  <p className="text-sm">
                    <Link href={`/u/${author.username}`} className="font-semibold hover:underline">
                      {author.displayName}
                    </Link>
                    {recipient && <span className="text-muted"> to {recipient.displayName}</span>}
                    <span className="block text-muted">
                      {item.subjectType === "comment" ? "Comment" : "Post"} · <Time date={item.createdAt} />
                    </span>
                  </p>
                </div>
                <div className="text-lg leading-relaxed">
                  <Reading text={item.body} signals={item.signals} />
                </div>
                {item.mediaId && (
                  // biome-ignore lint/performance/noImgElement: private and already resized by our own route
                  <img
                    src={`/media/${item.mediaId}`}
                    alt="Attached to the post"
                    className="max-h-72 rounded-xl"
                    loading="lazy"
                  />
                )}
                {item.appeal && (
                  <p className="rounded-xl bg-primary-soft px-4 py-3">
                    <strong>Appeal:</strong> {item.appeal}
                  </p>
                )}
                {reasons.length > 0 && (
                  <p className="rounded-xl bg-warn-soft px-4 py-3">
                    <strong>
                      Reported by {reasons.length} {reasons.length === 1 ? "person" : "people"}:
                    </strong>{" "}
                    {[...new Set(reasons)].join("; ")}
                  </p>
                )}
              </div>
              <div className="space-y-3">
                <p className="text-sm">
                  <strong className="block text-base">
                    {item.category ? CATEGORY_LABELS[item.category] : "Nothing detected"} · score{" "}
                    {Math.round(item.score * 100)}
                  </strong>
                  <span className="text-muted">{reasonsOf(item.signals).join(" · ")}</span>
                </p>
                {decided ? (
                  <p className="text-sm">
                    <strong>{item.state === "approved" ? "Shown" : "Kept off"}</strong> by{" "}
                    {reviewer?.displayName ?? "the engine"}
                    {item.note && <span className="block text-muted">{item.note}</span>}
                  </p>
                ) : author.id === viewer.id ? (
                  <p className="text-sm text-muted">You wrote this, so another moderator has to decide.</p>
                ) : (
                  <DecisionForm caseId={item.id} />
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

import type { Metadata } from "next";
import { ActionButton } from "@/components/action-button";
import { Reading, reasonsOf } from "@/components/reading";
import { AppealForm } from "@/components/safety-forms";
import { Avatar, PageTitle, Time } from "@/components/ui";
import { answerAsk, unblockPerson } from "@/server/actions/social";
import { requireViewer } from "@/server/auth";
import type { Case } from "@/server/db";
import { listOwnCases, listWallAsks } from "@/server/moderation";
import { listBlocked } from "@/server/people";

export const metadata: Metadata = { title: "Safety" };

function outcomeOf(item: Case) {
  if (item.state === "open")
    return { label: item.appeal ? "Appeal sent" : "Waiting for a moderator", tone: "bg-warn-soft" };
  if (item.state === "asking") return { label: "Waiting for them to decide", tone: "bg-warn-soft" };
  if (item.state === "approved") return { label: "Posted after a check", tone: "bg-primary-soft" };
  return { label: item.reviewedAt ? "Not shown" : "Not posted", tone: "bg-danger-soft" };
}

export default async function SafetyPage() {
  const viewer = await requireViewer();
  const [asks, own, blocked] = await Promise.all([
    listWallAsks(viewer.id),
    listOwnCases(viewer.id),
    listBlocked(viewer.id),
  ]);
  return (
    <>
      <PageTitle title="Safety">What was held back, why, and what you can do about it.</PageTitle>

      {asks.length > 0 && (
        <section className="mb-10">
          <h2 className="text-xl">Written to you</h2>
          <p className="mt-1 mb-4 text-muted">
            These might be unkind. Nobody else has seen them, and you do not have to read them.
          </p>
          <ul className="space-y-3">
            {asks.map(({ case: item, author }) => (
              <li key={item.id} className="card space-y-4 p-4">
                <div className="flex items-center gap-3">
                  <Avatar person={author} size={36} />
                  <p className="flex-1 font-semibold">{author.displayName}</p>
                  <span className="text-sm text-muted">
                    <Time date={item.createdAt} />
                  </span>
                </div>
                <details className="rounded-xl bg-sunken px-4 py-3">
                  <summary className="font-medium">Show the message</summary>
                  <div className="mt-2">
                    <Reading text={item.body} signals={[]} />
                    {item.mediaId && (
                      // biome-ignore lint/performance/noImgElement: private and already resized by our own route
                      <img
                        src={`/media/${item.mediaId}`}
                        alt="Attached"
                        loading="lazy"
                        className="mt-3 max-h-80 rounded-lg"
                      />
                    )}
                  </div>
                </details>
                <div className="flex flex-wrap items-center gap-2">
                  <ActionButton action={answerAsk.bind(null, item.id, "decline")} className="btn btn-primary">
                    Decline
                  </ActionButton>
                  <ActionButton action={answerAsk.bind(null, item.id, "accept")}>Accept, just between us</ActionButton>
                  <ActionButton action={answerAsk.bind(null, item.id, "report")} className="btn btn-danger">
                    Report
                  </ActionButton>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mb-10">
        <h2 className="mb-4 text-xl">Written by you</h2>
        {own.length === 0 ? (
          <p className="text-muted">Nothing you wrote has been held back.</p>
        ) : (
          <ul className="space-y-3">
            {own.map((item) => {
              const outcome = outcomeOf(item);
              const canAppeal = item.state === "removed" && !item.reviewerId && !item.appealedAt;
              return (
                <li key={item.id} className="card space-y-3 p-4">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className={`rounded-full px-3 py-1 font-semibold ${outcome.tone}`}>{outcome.label}</span>
                    <span className="text-muted">
                      {item.subjectType === "comment" ? "Comment" : "Post"} · <Time date={item.createdAt} />
                    </span>
                  </div>
                  <Reading text={item.body} signals={item.signals} />
                  {item.signals.length > 0 && (
                    <p className="text-sm text-muted">{reasonsOf(item.signals).join(" · ")}</p>
                  )}
                  {item.note && (
                    <p className="text-sm">
                      <strong>From the moderator:</strong> {item.note}
                    </p>
                  )}
                  {canAppeal && <AppealForm caseId={item.id} />}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-4 text-xl">People you blocked</h2>
        {blocked.length === 0 ? (
          <p className="text-muted">Nobody. You can block someone from their profile.</p>
        ) : (
          <ul className="card divide-y divide-line">
            {blocked.map((person) => (
              <li key={person.id} className="flex items-center gap-3 p-4">
                <Avatar person={person} size={36} />
                <span className="flex-1 font-semibold">{person.displayName}</span>
                <ActionButton action={unblockPerson.bind(null, person.id)}>Unblock</ActionButton>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

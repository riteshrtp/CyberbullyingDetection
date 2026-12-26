import { Empty, Time } from "@/components/ui";
import { requireModerator } from "@/server/auth";
import { listAudit } from "@/server/moderation";

export default async function LogPage() {
  await requireModerator();
  const entries = await listAudit();
  if (!entries.length) return <Empty title="Nothing logged yet">Every moderation decision will be listed here.</Empty>;
  return (
    <ul className="card divide-y divide-line">
      {entries.map((entry) => (
        <li key={entry.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 p-4">
          <strong className="font-semibold">{entry.action}</strong>
          <span className="min-w-40 flex-1 break-words">{entry.detail}</span>
          <span className="text-sm text-muted">
            {entry.actor?.displayName ?? "Deleted account"} · <Time date={entry.createdAt} />
          </span>
        </li>
      ))}
    </ul>
  );
}

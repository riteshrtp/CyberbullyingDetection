import Link from "next/link";
import { StoppedChart } from "@/components/chart";
import { CATEGORY_LABELS } from "@/moderation/types";
import { requireModerator } from "@/server/auth";
import { getOverview } from "@/server/moderation";

export default async function OverviewPage() {
  await requireModerator();
  const data = await getOverview();
  const most = Math.max(1, ...data.byCategory.map((row) => row.n));
  const stats = [
    { label: "Waiting for a decision", value: data.waiting, href: "/admin/queue" },
    { label: "Posts published", value: data.published },
    { label: "Messages stopped", value: data.stopped },
    { label: "Appeals upheld", value: data.appeals ? `${data.overturned} of ${data.appeals}` : "None yet" },
  ];
  return (
    <div className="space-y-5">
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="card flex flex-col p-4">
            <dt className="text-sm text-muted">{stat.label}</dt>
            <dd className="mt-1 font-display text-3xl font-semibold">
              {stat.href ? (
                <Link href={stat.href} className="hover:underline">
                  {stat.value}
                </Link>
              ) : (
                stat.value
              )}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted">
        Posts and stopped messages cover the last 14 days. {data.people} active{" "}
        {data.people === 1 ? "person" : "people"}.
      </p>
      <StoppedChart days={data.series} />
      {data.byCategory.length > 0 && (
        <section className="card p-5">
          <h2 className="mb-4 text-lg">Why messages were stopped or reported</h2>
          <ul className="space-y-3">
            {data.byCategory.map((row) => (
              <li key={row.category} className="grid grid-cols-[9rem_1fr] items-center gap-3 text-sm">
                <span>{row.category && CATEGORY_LABELS[row.category]}</span>
                <span className="flex items-center gap-2">
                  <span className="h-4 rounded-r bg-primary" style={{ width: `${(row.n / most) * 85}%` }} />
                  <span className="tabular-nums">{row.n}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

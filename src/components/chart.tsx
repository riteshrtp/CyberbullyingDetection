type Day = { date: string; held: number; blocked: number };

const HEIGHT = 160;
const label = (date: string) =>
  new Intl.DateTimeFormat("en", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(date));

function niceMax(value: number) {
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000].find((s) => s * 4 >= value) ?? value / 4;
  return Math.max(4, step * Math.ceil(value / step));
}

/** Messages stopped per day, split by what the engine did with them. */
export function StoppedChart({ days }: { days: Day[] }) {
  const max = niceMax(Math.max(...days.map((day) => day.held + day.blocked)));
  const px = (n: number) => (n / max) * HEIGHT;
  return (
    <figure className="card p-5">
      <figcaption className="mb-5 flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="text-lg">Messages stopped per day</h2>
        <span className="flex gap-4 text-sm text-muted">
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-xs bg-(--chart-held)" /> Held
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-xs bg-(--chart-blocked)" /> Blocked
          </span>
        </span>
      </figcaption>
      <div aria-hidden className="grid grid-cols-[auto_1fr] gap-x-3 text-xs text-muted tabular-nums">
        <div className="flex flex-col justify-between text-right leading-none" style={{ height: HEIGHT }}>
          <span className="-translate-y-1/2">{max}</span>
          <span>{max / 2}</span>
          <span className="translate-y-1/2">0</span>
        </div>
        <div className="relative flex border-b border-control" style={{ height: HEIGHT }}>
          <span className="absolute inset-x-0 top-0 border-t border-line" />
          <span className="absolute inset-x-0 top-1/2 border-t border-line" />
          {days.map((day, i) => (
            <div
              key={day.date}
              className="group relative flex flex-1 flex-col items-center justify-end hover:bg-sunken"
            >
              {day.held > 0 && (
                <span
                  className={`w-3/5 max-w-6 rounded-t bg-(--chart-held) ${day.blocked ? "mb-0.5" : ""}`}
                  style={{ height: px(day.held) }}
                />
              )}
              {day.blocked > 0 && (
                <span
                  className={`w-3/5 max-w-6 bg-(--chart-blocked) ${day.held ? "" : "rounded-t"}`}
                  style={{ height: px(day.blocked) }}
                />
              )}
              <span
                className={`pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-lg border border-line bg-surface px-3 py-2 text-sm whitespace-nowrap text-ink shadow-lg group-hover:block ${
                  i < 3 ? "left-0" : i > days.length - 4 ? "right-0" : ""
                }`}
              >
                <strong>{label(day.date)}</strong>
                <br />
                {day.held} held, {day.blocked} blocked
              </span>
            </div>
          ))}
        </div>
        <span />
        <div className="flex justify-between pt-2">
          <span>{label(days[0]?.date ?? "")}</span>
          <span>{label(days.at(-1)?.date ?? "")}</span>
        </div>
      </div>
      <details className="mt-4 text-sm">
        <summary className="link w-fit list-none">Show as a table</summary>
        <table className="mt-3 w-full text-left tabular-nums">
          <thead className="text-muted">
            <tr>
              <th className="py-1 font-medium">Day</th>
              <th className="py-1 font-medium">Held</th>
              <th className="py-1 font-medium">Blocked</th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.date} className="border-t border-line">
                <td className="py-1">{label(day.date)}</td>
                <td className="py-1">{day.held}</td>
                <td className="py-1">{day.blocked}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

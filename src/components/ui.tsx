import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

export function Brand({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight">
      {/* biome-ignore lint/performance/noImgElement: a static vector needs no optimising */}
      <img src="/icon.svg" alt="" width={30} height={30} />
      kindred
    </Link>
  );
}

const HUES = [165, 38, 205, 330, 262, 95, 14, 185];

export function Avatar({
  person,
  size = 40,
}: {
  person: { displayName: string; username: string; avatarId: string | null };
  size?: number;
}) {
  if (person.avatarId) {
    return (
      // biome-ignore lint/performance/noImgElement: private, already resized, and served by our own route
      <img
        src={`/media/${person.avatarId}`}
        alt=""
        width={size}
        height={size}
        className="shrink-0 rounded-full object-cover"
        style={{ width: size, height: size }}
      />
    );
  }
  const initials = person.displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => [...part][0]?.toUpperCase())
    .join("");
  const hue = HUES[[...person.username].reduce((sum, char) => sum + char.charCodeAt(0), 0) % HUES.length];
  return (
    <span
      aria-hidden
      className="grid shrink-0 place-items-center rounded-full font-semibold select-none"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        background: `light-dark(hsl(${hue} 45% 86%), hsl(${hue} 28% 26%))`,
        color: `light-dark(hsl(${hue} 60% 22%), hsl(${hue} 55% 84%))`,
      }}
    >
      {initials}
    </span>
  );
}

export function Field({
  label,
  hint,
  error,
  ...input
}: { label: string; hint?: string; error?: string } & ComponentProps<"input">) {
  const id = input.id ?? input.name;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <input
        {...input}
        id={id}
        className={`field ${error ? "border-danger" : ""}`}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-note` : undefined}
      />
      {(error || hint) && (
        <p id={`${id}-note`} className={`mt-1.5 text-sm ${error ? "text-danger" : "text-muted"}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}

const TONES = {
  good: "bg-primary-soft text-ink",
  warn: "bg-warn-soft text-ink",
  bad: "bg-danger-soft text-ink",
  plain: "bg-sunken text-ink",
};

export function Notice({ tone = "plain", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return (
    <div role="status" className={`rounded-xl px-4 py-3 text-sm leading-relaxed ${TONES[tone]}`}>
      {children}
    </div>
  );
}

export function PageTitle({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="mb-5">
      <h1 className="text-2xl sm:text-3xl">{title}</h1>
      {children && <p className="mt-1.5 max-w-prose text-muted">{children}</p>}
    </header>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="card px-6 py-12 text-center">
      <h2 className="text-lg">{title}</h2>
      {children && <div className="mx-auto mt-2 max-w-sm text-muted">{children}</div>}
    </div>
  );
}

export function Tabs({ tabs }: { tabs: { href: string; label: string; active: boolean; count?: number }[] }) {
  return (
    <nav aria-label="Views" className="mb-5 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((tab) => (
        <Link
          key={tab.href}
          href={tab.href}
          aria-current={tab.active ? "page" : undefined}
          className={`-mb-px flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm font-semibold whitespace-nowrap ${
            tab.active ? "border-primary text-ink" : "border-transparent text-muted hover:text-ink"
          }`}
        >
          {tab.label}
          {tab.count ? (
            <span className="rounded-full bg-sun px-1.5 text-xs leading-5 text-[#12211d] tabular-nums">
              {tab.count}
            </span>
          ) : null}
        </Link>
      ))}
    </nav>
  );
}

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto", style: "short" });

export function Time({ date }: { date: Date }) {
  const seconds = (date.getTime() - Date.now()) / 1000;
  const steps = [
    ["day", 86_400],
    ["hour", 3600],
    ["minute", 60],
  ] as const;
  const step = steps.find(([, size]) => Math.abs(seconds) >= size);
  const label =
    seconds < -7 * 86_400
      ? new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric" }).format(date)
      : step
        ? relative.format(Math.round(seconds / step[1]), step[0])
        : "just now";
  return (
    <time dateTime={date.toISOString()} className="whitespace-nowrap">
      {label}
    </time>
  );
}

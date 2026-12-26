"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

export function NavLink({
  href,
  icon,
  label,
  count,
  bar,
}: {
  href: string;
  icon: ReactNode;
  label: string;
  count?: number;
  bar?: boolean;
}) {
  const path = usePathname();
  const active = path === href || path.startsWith(`${href}/`);
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={
        bar
          ? `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium ${active ? "text-primary" : "text-muted"}`
          : `flex min-h-11 items-center gap-3 rounded-full px-4 font-medium ${active ? "bg-primary-soft text-ink" : "text-muted hover:bg-surface hover:text-ink"}`
      }
    >
      <span className="relative">
        {icon}
        {count ? (
          <span className="absolute -top-1.5 -right-2 min-w-4 rounded-full bg-sun px-1 text-center text-[11px] leading-4 font-bold text-[#12211d]">
            {count > 99 ? "99+" : count}
          </span>
        ) : null}
      </span>
      {label}
      {count ? <span className="sr-only">({count} new)</span> : null}
    </Link>
  );
}

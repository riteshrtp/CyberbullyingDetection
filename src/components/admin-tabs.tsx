"use client";

import { usePathname } from "next/navigation";
import { Tabs } from "./ui";

export function AdminTabs({ admin, open }: { admin: boolean; open: number }) {
  const path = usePathname();
  const tabs = [
    { href: "/admin", label: "Overview" },
    { href: "/admin/queue", label: "Queue", count: open },
    ...(admin ? [{ href: "/admin/words", label: "Words" }] : []),
    { href: "/admin/people", label: "People" },
    { href: "/admin/log", label: "Log" },
  ];
  return <Tabs tabs={tabs.map((tab) => ({ ...tab, active: path === tab.href }))} />;
}

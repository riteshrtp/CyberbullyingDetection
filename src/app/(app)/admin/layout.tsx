import type { Metadata } from "next";
import { AdminTabs } from "@/components/admin-tabs";
import { PageTitle } from "@/components/ui";
import { requireModerator } from "@/server/auth";
import { openCaseCount } from "@/server/moderation";

export const metadata: Metadata = { title: "Moderation" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireModerator();
  return (
    <div data-wide>
      <PageTitle title="Moderation" />
      <AdminTabs admin={viewer.role === "admin"} open={await openCaseCount()} />
      {children}
    </div>
  );
}

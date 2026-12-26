import { redirect } from "next/navigation";
import { Brand } from "@/components/ui";
import { getViewer } from "@/server/auth";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await getViewer()) redirect("/feed");
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-8 px-5 py-10">
      <Brand />
      {children}
    </main>
  );
}

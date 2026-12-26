import Link from "next/link";
import { connection } from "next/server";
import { Brand } from "@/components/ui";

export default async function NotFound() {
  // Rendered per request, because the security policy needs a fresh nonce each time.
  await connection();
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-6 px-5">
      <Brand />
      <h1 className="text-3xl">There is nothing here</h1>
      <p className="text-muted">It may have been deleted, or it was not shared with you.</p>
      <Link href="/feed" className="btn btn-primary w-fit">
        Go to your feed
      </Link>
    </main>
  );
}

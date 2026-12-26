import type { Metadata } from "next";
import Link from "next/link";
import { ResetForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Choose a new password" };

export default async function ResetPage({ searchParams }: PageProps<"/reset-password">) {
  const { token } = await searchParams;
  return (
    <>
      <h1 className="text-3xl">Choose a new password</h1>
      {typeof token === "string" ? (
        <ResetForm token={token} />
      ) : (
        <p>
          This link is incomplete.{" "}
          <Link href="/forgot-password" className="link">
            Ask for a new one
          </Link>
        </p>
      )}
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/components/auth-forms";
import { Notice } from "@/components/ui";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { reset } = await searchParams;
  return (
    <>
      <h1 className="text-3xl">Sign in</h1>
      {reset === "done" && <Notice tone="good">Your password is changed. Sign in with the new one.</Notice>}
      <LoginForm />
      <p className="text-muted">
        New here?{" "}
        <Link href="/register" className="link">
          Create an account
        </Link>
      </p>
    </>
  );
}

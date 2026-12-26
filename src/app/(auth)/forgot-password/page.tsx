import type { Metadata } from "next";
import Link from "next/link";
import { ForgotForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Reset your password" };

export default function ForgotPage() {
  return (
    <>
      <div>
        <h1 className="text-3xl">Reset your password</h1>
        <p className="mt-2 text-muted">Enter the email you signed up with and we will send you a link.</p>
      </div>
      <ForgotForm />
      <Link href="/login" className="link w-fit">
        Back to sign in
      </Link>
    </>
  );
}

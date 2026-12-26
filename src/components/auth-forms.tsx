"use client";

import Link from "next/link";
import { finishReset, login, register, requestReset } from "@/server/actions/account";
import { ActionForm } from "./form";
import { Field } from "./ui";

const WIDE = "btn btn-primary min-h-12 w-full text-base";

export function LoginForm() {
  return (
    <ActionForm action={login} submit="Sign in" pendingLabel="Signing in…" submitClass={WIDE}>
      {(state) => (
        <>
          <Field
            label="Username or email"
            name="login"
            autoComplete="username"
            autoCapitalize="none"
            defaultValue={state.values?.login}
            required
          />
          <Field label="Password" name="password" type="password" autoComplete="current-password" required />
          <p className="text-right text-sm">
            <Link href="/forgot-password" className="link">
              Forgot your password?
            </Link>
          </p>
        </>
      )}
    </ActionForm>
  );
}

export function RegisterForm() {
  return (
    <ActionForm action={register} submit="Create account" pendingLabel="Creating your account…" submitClass={WIDE}>
      {({ errors, values }) => (
        <>
          <Field
            label="Your name"
            name="displayName"
            autoComplete="name"
            defaultValue={values?.displayName}
            error={errors?.displayName}
            required
          />
          <Field
            label="Username"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            hint="How friends find and mention you."
            defaultValue={values?.username}
            error={errors?.username}
            required
          />
          <Field
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            hint="Only used to reset your password. Never shown to anyone."
            defaultValue={values?.email}
            error={errors?.email}
            required
          />
          <Field
            label="Password"
            name="password"
            type="password"
            autoComplete="new-password"
            hint="At least 10 characters."
            error={errors?.password}
            required
          />
          <div>
            <label className="flex min-h-11 items-center gap-3">
              <input type="checkbox" name="age" className="size-5 accent-primary" required />I am 13 or older
            </label>
            {errors?.age && <p className="text-sm text-danger">{errors.age}</p>}
          </div>
        </>
      )}
    </ActionForm>
  );
}

export function ForgotForm() {
  return (
    <ActionForm action={requestReset} submit="Send reset link" pendingLabel="Sending…" submitClass={WIDE} hideOnSuccess>
      {({ errors }) => (
        <Field label="Email" name="email" type="email" autoComplete="email" error={errors?.email} required />
      )}
    </ActionForm>
  );
}

export function ResetForm({ token }: { token: string }) {
  return (
    <ActionForm action={finishReset} submit="Save new password" submitClass={WIDE}>
      {({ errors }) => (
        <>
          <input type="hidden" name="token" value={token} />
          <Field
            label="New password"
            name="password"
            type="password"
            autoComplete="new-password"
            hint="At least 10 characters."
            error={errors?.password}
            required
          />
        </>
      )}
    </ActionForm>
  );
}

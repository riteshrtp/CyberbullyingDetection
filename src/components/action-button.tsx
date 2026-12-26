"use client";

import { type ReactNode, useState, useTransition } from "react";
import type { FormState } from "@/server/actions/result";

/** A button that runs a server action, optionally after asking, and shows what went wrong. */
export function ActionButton({
  action,
  children,
  className = "btn btn-quiet",
  confirm: question,
  ...rest
}: {
  action: () => Promise<FormState>;
  children: ReactNode;
  className?: string;
  confirm?: string;
  "aria-label"?: string;
  "aria-pressed"?: boolean;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <>
      <button
        {...rest}
        type="button"
        disabled={pending}
        className={className}
        onClick={() => {
          if (question && !window.confirm(question)) return;
          start(async () => {
            const result = await action();
            setError(result.ok ? undefined : result.message);
          });
        }}
      >
        {children}
      </button>
      {error && (
        <span role="alert" className="text-sm text-danger">
          {error}
        </span>
      )}
    </>
  );
}

/** A dropdown that saves as soon as a choice is made. */
export function ActionSelect({
  action,
  value,
  options,
  label,
}: {
  action: (value: string) => Promise<FormState>;
  value: string;
  options: Record<string, string>;
  label: string;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  return (
    <>
      <select
        aria-label={label}
        disabled={pending}
        value={value}
        className="min-h-10 rounded-full border border-line bg-surface px-3 text-sm font-semibold"
        onChange={(event) => {
          const next = event.target.value;
          start(async () => {
            const result = await action(next);
            setError(result.ok ? undefined : result.message);
          });
        }}
      >
        {Object.entries(options).map(([key, name]) => (
          <option key={key} value={key}>
            {name}
          </option>
        ))}
      </select>
      {error && (
        <span role="alert" className="text-sm text-danger">
          {error}
        </span>
      )}
    </>
  );
}

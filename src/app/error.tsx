"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="mx-auto flex min-h-[60dvh] max-w-md flex-col justify-center gap-5 px-5">
      <h1 className="text-3xl">This page did not load</h1>
      <p className="text-muted">The problem is on our side and has been logged.</p>
      <button type="button" onClick={reset} className="btn btn-primary w-fit">
        Try again
      </button>
    </main>
  );
}

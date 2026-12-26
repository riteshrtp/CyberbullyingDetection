"use client";

import { sendAppeal } from "@/server/actions/social";
import { ActionForm } from "./form";

export function AppealForm({ caseId }: { caseId: string }) {
  return (
    <details>
      <summary className="link w-fit list-none">Ask a moderator to look again</summary>
      <ActionForm action={sendAppeal} submit="Send appeal" pendingLabel="Sending…" className="mt-3 space-y-3">
        {() => (
          <>
            <input type="hidden" name="caseId" value={caseId} />
            <label className="block text-sm font-semibold" htmlFor={`appeal-${caseId}`}>
              What should they know?
            </label>
            <textarea
              id={`appeal-${caseId}`}
              name="message"
              rows={2}
              maxLength={500}
              required
              placeholder="For example: it is a line from a song we both like"
              className="field"
            />
          </>
        )}
      </ActionForm>
    </details>
  );
}

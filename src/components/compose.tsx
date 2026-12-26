"use client";

import { ImagePlus, X } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { type ComposeState, publishComment, publishPost } from "@/server/actions/social";
import { reasonsOf } from "./reading";
import { SupportNote } from "./support";
import { Notice } from "./ui";
import { useCheck } from "./use-check";

const AUDIENCE_LABELS = { friends: "Friends", family: "Family", public: "Everyone", private: "Only me" };

function Outcome({ state }: { state: ComposeState }) {
  if (state.message) return <Notice tone="bad">{state.message}</Notice>;
  if (!state.analysis) return null;
  const why = reasonsOf(state.analysis.signals).join(" · ");
  const details = (
    <Link href="/safety" className="link">
      See why
    </Link>
  );
  return (
    <>
      {state.status === "held" && (
        <Notice tone="warn">
          <strong>Waiting for a moderator.</strong> We were not sure how this would land, so a person will check it.{" "}
          {why}. {details}
        </Notice>
      )}
      {state.status === "asking" && (
        <Notice tone="warn">
          <strong>They will decide.</strong> This might hurt, so we are asking the person before showing it. {why}.{" "}
          {details}
        </Notice>
      )}
      {state.status === "rejected" && (
        <Notice tone="bad">
          <strong>Not posted.</strong> {why}. Rephrase it and try again, or {details} and appeal.
        </Notice>
      )}
      {state.analysis.offerSupport && <SupportNote />}
    </>
  );
}

/** Quietly says how a draft reads, while there is still time to change it. */
function Hint({ text }: { text: string }) {
  const check = useCheck(text);
  if (!text.trim() || !check || check.analysis.verdict === "allow") return null;
  return (
    <p className="flex items-start gap-2 text-sm text-warn" role="status">
      <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-sun" />
      <span>
        {check.analysis.verdict === "block"
          ? "This will not be posted as written."
          : "This could hurt someone. It would be checked before it is posted."}{" "}
        {reasonsOf(check.analysis.signals)[0]}.
      </span>
    </p>
  );
}

export function Composer({
  placeholder = "What is going on?",
  wallOwnerId,
  sharedPostId,
  allowPhoto = true,
}: {
  placeholder?: string;
  wallOwnerId?: string;
  sharedPostId?: string;
  allowPhoto?: boolean;
}) {
  const [state, action, pending] = useActionState<ComposeState, FormData>(publishPost, {});
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  const clearPhoto = () => {
    if (file.current) file.current.value = "";
    setPreview(null);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: `at` changes once per submission
  useEffect(() => {
    // Keep the words after a rejection, so they can be changed rather than retyped.
    if (state.ok && state.status !== "rejected") setText("");
    setPreview(null);
  }, [state.at]);

  useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);

  const audiences = wallOwnerId
    ? (["friends", "private"] as const)
    : (["friends", "family", "public", "private"] as const);
  return (
    <form action={action} className="card space-y-3 p-4">
      {wallOwnerId && <input type="hidden" name="wallOwnerId" value={wallOwnerId} />}
      {sharedPostId && <input type="hidden" name="sharedPostId" value={sharedPostId} />}
      <textarea
        name="body"
        value={text}
        onChange={(event) => setText(event.target.value)}
        maxLength={2000}
        rows={3}
        placeholder={placeholder}
        aria-label={placeholder}
        className="field-sizing-content max-h-80 min-h-20 w-full resize-none bg-transparent px-1 text-lg leading-relaxed outline-none placeholder:text-muted"
      />
      {preview && (
        <div className="relative w-fit">
          {/* biome-ignore lint/performance/noImgElement: local preview of a chosen file */}
          <img src={preview} alt="Chosen file" className="max-h-60 rounded-xl" />
          <button
            type="button"
            onClick={clearPhoto}
            aria-label="Remove photo"
            className="absolute top-2 right-2 grid size-9 place-items-center rounded-full bg-black/70 text-white"
          >
            <X size={18} />
          </button>
        </div>
      )}
      <Hint text={text} />
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
        {allowPhoto && (
          <label className="btn btn-quiet cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-primary">
            <ImagePlus size={18} aria-hidden /> Photo
            <input
              ref={file}
              type="file"
              name="photo"
              accept="image/*"
              className="sr-only"
              onChange={(event) => {
                const chosen = event.target.files?.[0];
                setPreview(chosen ? URL.createObjectURL(chosen) : null);
              }}
            />
          </label>
        )}
        <label className="flex items-center gap-2 text-sm text-muted">
          <span className="max-sm:sr-only">{wallOwnerId ? "Seen by" : "Share with"}</span>
          <select
            name="audience"
            className="min-h-10 rounded-full border border-line bg-surface px-3 font-semibold text-ink"
          >
            {audiences.map((audience) => (
              <option key={audience} value={audience}>
                {wallOwnerId
                  ? { friends: "Their friends", private: "Only them" }[audience as "friends"]
                  : AUDIENCE_LABELS[audience]}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={pending} className="btn btn-primary ml-auto px-6">
          {pending ? "Posting…" : sharedPostId ? "Share" : "Post"}
        </button>
      </div>
      <Outcome state={state} />
      {state.ok && state.status === "published" && !text && (
        <p role="status" className="text-sm text-muted">
          Posted.
        </p>
      )}
    </form>
  );
}

export function CommentForm({ postId }: { postId: string }) {
  const [state, action, pending] = useActionState<ComposeState, FormData>(publishComment, {});
  const [text, setText] = useState("");
  // biome-ignore lint/correctness/useExhaustiveDependencies: `at` changes once per submission
  useEffect(() => {
    if (state.ok && state.status !== "rejected") setText("");
  }, [state.at]);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="postId" value={postId} />
      <div className="flex items-end gap-2">
        <textarea
          name="body"
          value={text}
          onChange={(event) => setText(event.target.value)}
          rows={1}
          maxLength={1000}
          placeholder="Write a comment"
          aria-label="Write a comment"
          className="field field-sizing-content max-h-40 resize-none"
        />
        <button type="submit" disabled={pending || !text.trim()} className="btn btn-primary min-h-11">
          {pending ? "Sending…" : "Send"}
        </button>
      </div>
      <Hint text={text} />
      <Outcome state={state} />
    </form>
  );
}

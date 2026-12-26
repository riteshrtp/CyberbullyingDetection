import { Ellipsis, Heart, MessageCircle, Repeat2 } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";
import { likePost, removePost } from "@/server/actions/social";
import type { Viewer } from "@/server/auth";
import type { PostView } from "@/server/posts";
import { ActionButton } from "./action-button";
import { ReportDialog } from "./report-dialog";
import { Avatar, Time } from "./ui";

const AUDIENCE = { public: "Everyone", friends: "Friends", family: "Family", private: "Private" };

/** Post text with @mentions and web addresses turned into links. */
export function RichText({ text }: { text: string }) {
  const parts = text.split(/((?<![\w@])@[a-z0-9_]{3,24}|https?:\/\/[^\s<>"']+)/gi);
  return parts.map((part, index) => {
    // biome-ignore lint/suspicious/noArrayIndexKey: parts never reorder
    if (index % 2 === 0) return <Fragment key={index}>{part}</Fragment>;
    return part.startsWith("@") ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: parts never reorder
      <Link key={index} href={`/u/${part.slice(1).toLowerCase()}`} className="link">
        {part}
      </Link>
    ) : (
      // biome-ignore lint/suspicious/noArrayIndexKey: parts never reorder
      <a key={index} href={part} className="link break-all" target="_blank" rel="noreferrer nofollow">
        {part}
      </a>
    );
  });
}

function Body({ post }: { post: Omit<PostView, "shared"> }) {
  return (
    <>
      {post.body && (
        <p className="leading-relaxed break-words whitespace-pre-wrap">
          <RichText text={post.body} />
        </p>
      )}
      {post.photo && (
        // biome-ignore lint/performance/noImgElement: private and already resized by our own route
        <img
          src={`/media/${post.photo.id}`}
          width={post.photo.width}
          height={post.photo.height}
          alt={`Shared by ${post.author.displayName}`}
          loading="lazy"
          className="max-h-[36rem] w-full rounded-xl bg-sunken object-contain"
        />
      )}
    </>
  );
}

function Byline({ post, size }: { post: Omit<PostView, "shared">; size: number }) {
  const { author, wallOwner } = post;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3">
      <Avatar person={author} size={size} />
      <div className="min-w-0">
        <p className="leading-snug break-words">
          <Link href={`/u/${author.username}`} className="font-semibold hover:underline">
            {author.displayName}
          </Link>
          {wallOwner && (
            <>
              <span className="text-muted"> to </span>
              <Link href={`/u/${wallOwner.username}`} className="font-semibold hover:underline">
                {wallOwner.displayName}
              </Link>
            </>
          )}
        </p>
        <p className="text-sm text-muted">
          <Link href={`/post/${post.id}`} className="hover:underline">
            <Time date={post.createdAt} />
          </Link>{" "}
          · {AUDIENCE[post.audience]}
        </p>
      </div>
    </div>
  );
}

const MENU_ITEM = "flex min-h-10 w-full items-center rounded-lg px-3 text-left text-sm font-medium hover:bg-sunken";
const COUNTER =
  "inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-sm font-medium text-muted hover:bg-sunken hover:text-ink";

export function PostCard({ post, viewer }: { post: PostView; viewer: Viewer }) {
  const mine = post.author.id === viewer.id;
  const canDelete = mine || post.wallOwner?.id === viewer.id;
  return (
    <article className="card space-y-3 p-4 sm:p-5">
      <header className="flex items-start gap-2">
        <Byline post={post} size={44} />
        <details className="group relative">
          <summary
            aria-label="More options"
            className="grid size-10 list-none place-items-center rounded-full text-muted hover:bg-sunken [&::-webkit-details-marker]:hidden"
          >
            <Ellipsis size={20} />
          </summary>
          <div className="absolute right-0 z-10 w-44 rounded-xl border border-line bg-surface p-1 shadow-lg">
            {canDelete && (
              <ActionButton
                action={removePost.bind(null, post.id)}
                confirm="Delete this post? This cannot be undone."
                className={`${MENU_ITEM} text-danger`}
              >
                {mine ? "Delete" : "Remove from my wall"}
              </ActionButton>
            )}
            {!mine && <ReportDialog type="post" id={post.id} className={MENU_ITEM} />}
          </div>
        </details>
      </header>
      <Body post={post} />
      {post.shared && (
        <div className="space-y-3 rounded-xl border border-line p-4">
          <Byline post={post.shared} size={32} />
          <Body post={post.shared} />
        </div>
      )}
      {post.sharedPostId && !post.shared && (
        <p className="rounded-xl border border-line p-4 text-sm text-muted">The original post is not available.</p>
      )}
      <footer className="-mx-2 -mb-1 flex items-center gap-1">
        <ActionButton
          action={likePost.bind(null, post.id)}
          aria-pressed={post.liked}
          aria-label={`Like (${post.likes})`}
          className={`${COUNTER} ${post.liked ? "text-danger hover:text-danger" : ""}`}
        >
          <Heart size={19} fill={post.liked ? "currentColor" : "none"} aria-hidden />
          <span className="tabular-nums">{post.likes || ""}</span>
        </ActionButton>
        <Link href={`/post/${post.id}`} aria-label={`Comments (${post.comments})`} className={COUNTER}>
          <MessageCircle size={19} aria-hidden />
          <span className="tabular-nums">{post.comments || ""}</span>
        </Link>
        {post.audience === "public" && (
          <Link href={`/share/${post.id}`} aria-label="Share" className={COUNTER}>
            <Repeat2 size={20} aria-hidden />
          </Link>
        )}
      </footer>
    </article>
  );
}

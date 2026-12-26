import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/action-button";
import { CommentForm } from "@/components/compose";
import { PostCard, RichText } from "@/components/post-card";
import { ReportDialog } from "@/components/report-dialog";
import { Avatar, Time } from "@/components/ui";
import { removeComment } from "@/server/actions/social";
import { requireViewer } from "@/server/auth";
import { getPost, listComments } from "@/server/posts";

export const metadata: Metadata = { title: "Post" };

export default async function PostPage({ params }: PageProps<"/post/[id]">) {
  const viewer = await requireViewer();
  const post = await getPost(viewer, (await params).id);
  if (!post) notFound();
  const comments = await listComments(viewer, post.id);
  const small = "min-h-8 text-muted hover:text-ink hover:underline";
  return (
    <>
      <h1 className="sr-only">Post by {post.author.displayName}</h1>
      <PostCard post={post} viewer={viewer} />
      <section aria-label="Comments" className="mt-6 space-y-5">
        <CommentForm postId={post.id} />
        <ul className="space-y-5">
          {comments.map((comment) => (
            <li key={comment.id} className="flex gap-3">
              <Avatar person={comment.author} size={36} />
              <div className="min-w-0 flex-1">
                <p className="text-sm">
                  <Link href={`/u/${comment.author.username}`} className="font-semibold hover:underline">
                    {comment.author.displayName}
                  </Link>{" "}
                  <span className="text-muted">
                    <Time date={comment.createdAt} />
                  </span>
                </p>
                <p className="break-words whitespace-pre-wrap">
                  <RichText text={comment.body} />
                </p>
                <div className="flex gap-4 text-sm">
                  {(comment.author.id === viewer.id || post.author.id === viewer.id) && (
                    <ActionButton
                      action={removeComment.bind(null, comment.id)}
                      confirm="Delete this comment?"
                      className={small}
                    >
                      Delete
                    </ActionButton>
                  )}
                  {comment.author.id !== viewer.id && <ReportDialog type="comment" id={comment.id} className={small} />}
                </div>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Composer } from "@/components/compose";
import { PostCard } from "@/components/post-card";
import { PageTitle } from "@/components/ui";
import { requireViewer } from "@/server/auth";
import { getPost } from "@/server/posts";

export const metadata: Metadata = { title: "Share a post" };

export default async function SharePage({ params }: PageProps<"/share/[id]">) {
  const viewer = await requireViewer();
  const post = await getPost(viewer, (await params).id);
  if (post?.audience !== "public") notFound();
  return (
    <>
      <PageTitle title="Share this post" />
      <div className="space-y-5">
        <Composer sharedPostId={post.id} placeholder="Say something about it (optional)" allowPhoto={false} />
        <PostCard post={post} viewer={viewer} />
      </div>
    </>
  );
}

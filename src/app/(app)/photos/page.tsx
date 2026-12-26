import type { Metadata } from "next";
import Link from "next/link";
import { parseBefore } from "@/components/post-list";
import { Empty, PageTitle } from "@/components/ui";
import { requireViewer } from "@/server/auth";
import { listPosts } from "@/server/posts";

export const metadata: Metadata = { title: "Photos" };

export default async function PhotosPage({ searchParams }: PageProps<"/photos">) {
  const viewer = await requireViewer();
  const { before } = await searchParams;
  const { posts, next } = await listPosts(viewer, { kind: "photos" }, parseBefore(before));
  return (
    <>
      <PageTitle title="Photos">Everything shared with you, newest first.</PageTitle>
      {posts.length === 0 ? (
        <Empty title="No photos yet">Add one to a post and it will show up here.</Empty>
      ) : (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {posts.map(
            (post) =>
              post.photo && (
                <li key={post.id}>
                  <Link href={`/post/${post.id}`} className="group block">
                    {/* biome-ignore lint/performance/noImgElement: private and already resized by our own route */}
                    <img
                      src={`/media/${post.photo.id}`}
                      alt={post.body.slice(0, 120) || `Photo by ${post.author.displayName}`}
                      loading="lazy"
                      className="aspect-square w-full rounded-xl bg-line object-cover"
                    />
                    <span className="mt-1.5 block truncate text-sm text-muted group-hover:text-ink">
                      {post.author.displayName}
                    </span>
                  </Link>
                </li>
              ),
          )}
        </ul>
      )}
      {next && (
        <Link href={`/photos?before=${next}`} className="btn btn-quiet mt-5 w-full">
          Older photos
        </Link>
      )}
    </>
  );
}

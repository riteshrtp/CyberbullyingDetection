import Link from "next/link";
import type { ReactNode } from "react";
import type { Viewer } from "@/server/auth";
import type { PostView } from "@/server/posts";
import { PostCard } from "./post-card";

export function PostList({
  posts,
  next,
  viewer,
  path,
  empty,
}: {
  posts: PostView[];
  next?: number;
  viewer: Viewer;
  /** Address of this list, used for the link to older posts. */
  path: string;
  empty: ReactNode;
}) {
  if (!posts.length) return empty;
  return (
    <div className="space-y-4">
      {posts.map((post) => (
        <PostCard key={post.id} post={post} viewer={viewer} />
      ))}
      {next && (
        <Link href={`${path}${path.includes("?") ? "&" : "?"}before=${next}`} className="btn btn-quiet w-full">
          Older posts
        </Link>
      )}
    </div>
  );
}

export const parseBefore = (value: unknown) => {
  const number = Number(value);
  return Number.isSafeInteger(number) && number > 0 ? number : undefined;
};

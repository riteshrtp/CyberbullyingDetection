import type { Metadata } from "next";
import Link from "next/link";
import { Composer } from "@/components/compose";
import { PostList, parseBefore } from "@/components/post-list";
import { Empty, Tabs } from "@/components/ui";
import { requireViewer } from "@/server/auth";
import { listPosts } from "@/server/posts";

export const metadata: Metadata = { title: "Feed" };

export default async function FeedPage({ searchParams }: PageProps<"/feed">) {
  const viewer = await requireViewer();
  const { view, before } = await searchParams;
  const everyone = view === "everyone";
  const feed = await listPosts(viewer, { kind: everyone ? "everyone" : "home" }, parseBefore(before));
  return (
    <>
      <h1 className="sr-only">Feed</h1>
      <div className="mb-5">
        <Composer placeholder={`What is going on, ${viewer.displayName.split(" ")[0]}?`} />
      </div>
      <Tabs
        tabs={[
          { href: "/feed", label: "Friends", active: !everyone },
          { href: "/feed?view=everyone", label: "Everyone", active: everyone },
        ]}
      />
      <PostList
        {...feed}
        viewer={viewer}
        path={everyone ? "/feed?view=everyone" : "/feed"}
        empty={
          before ? (
            <Empty title="That is everything" />
          ) : everyone ? (
            <Empty title="No public posts yet">Share something with everyone to start.</Empty>
          ) : (
            <Empty title="Your feed starts with your friends">
              <Link href="/friends?view=find" className="link">
                Find people you know
              </Link>{" "}
              or write your first post above.
            </Empty>
          )
        }
      />
    </>
  );
}

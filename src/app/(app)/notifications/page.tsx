import type { Metadata } from "next";
import Link from "next/link";
import { Avatar, Empty, PageTitle, Time } from "@/components/ui";
import { readNotifications } from "@/server/actions/social";
import { requireViewer } from "@/server/auth";
import { listNotifications } from "@/server/notify";

export const metadata: Metadata = { title: "Activity" };

type Item = Awaited<ReturnType<typeof listNotifications>>[number];

const TEXT: Record<Item["type"], string> = {
  friend_request: "wants to be friends.",
  friend_accepted: "accepted your friend request.",
  like: "liked your post.",
  comment: "commented on your post.",
  share: "shared your post.",
  mention: "mentioned you.",
  wall_post: "wrote on your wall.",
  wall_ask: "wrote you something that might hurt. You decide what happens to it.",
  case_approved: "A moderator checked your message. It is posted now.",
  case_removed: "A moderator decided your message will not be shown.",
};

function linkFor({ type, actor, postId }: Item) {
  if (type === "friend_request") return "/friends?view=requests";
  if (type === "friend_accepted" && actor) return `/u/${actor.username}`;
  if (type === "wall_ask" || type === "case_removed") return "/safety";
  return postId ? `/post/${postId}` : "/safety";
}

export default async function NotificationsPage() {
  const viewer = await requireViewer();
  const items = await listNotifications(viewer.id);
  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <PageTitle title="Activity" />
        {items.some((item) => !item.readAt) && (
          <form action={readNotifications}>
            <button type="submit" className="btn btn-quiet">
              Mark all as read
            </button>
          </form>
        )}
      </div>
      {items.length === 0 ? (
        <Empty title="Nothing new">Likes, comments and friend requests will show up here.</Empty>
      ) : (
        <ul className="card divide-y divide-line overflow-hidden">
          {items.map((item) => (
            <li key={item.id}>
              <Link
                href={linkFor(item)}
                className={`flex items-center gap-3 p-4 hover:bg-sunken ${item.readAt ? "" : "bg-primary-soft/60"}`}
              >
                {item.actor && <Avatar person={item.actor} />}
                <span className="flex-1">
                  {item.actor && <strong className="font-semibold">{item.actor.displayName} </strong>}
                  {TEXT[item.type]}
                  {!item.readAt && <span className="sr-only"> Unread.</span>}
                </span>
                <span className="text-sm text-muted">
                  <Time date={item.createdAt} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

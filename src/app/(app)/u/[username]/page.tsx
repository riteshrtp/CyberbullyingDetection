import { Briefcase, GraduationCap, School } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionButton } from "@/components/action-button";
import { Composer } from "@/components/compose";
import { FriendButtons } from "@/components/friend-buttons";
import { PostList, parseBefore } from "@/components/post-list";
import { Avatar, Empty } from "@/components/ui";
import { blockPerson } from "@/server/actions/social";
import { requireViewer } from "@/server/auth";
import { findProfile, getRelationship, listFriends } from "@/server/people";
import { listPosts } from "@/server/posts";

export async function generateMetadata({ params }: PageProps<"/u/[username]">): Promise<Metadata> {
  return { title: `@${(await params).username}` };
}

export default async function ProfilePage({ params, searchParams }: PageProps<"/u/[username]">) {
  const viewer = await requireViewer();
  const person = await findProfile(viewer.id, (await params).username);
  if (!person) notFound();
  const { kind, circle } = await getRelationship(viewer.id, person.id);
  const [friends, wall] = await Promise.all([
    listFriends(person.id, viewer.id),
    listPosts(viewer, { kind: "wall", userId: person.id }, parseBefore((await searchParams).before)),
  ]);
  const firstName = person.displayName.split(" ")[0];
  const facts = [
    { icon: Briefcase, text: person.employer },
    { icon: GraduationCap, text: person.university },
    { icon: School, text: person.school },
  ].filter((fact) => fact.text);

  return (
    <>
      <header className="card mb-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-4">
          <Avatar person={person} size={84} />
          <div className="min-w-40 flex-1">
            <h1 className="text-2xl break-words sm:text-3xl">{person.displayName}</h1>
            <p className="text-muted">@{person.username}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {kind === "self" ? (
              <Link href="/settings" className="btn btn-quiet">
                Edit profile
              </Link>
            ) : (
              <>
                <FriendButtons id={person.id} kind={kind} circle={circle} />
                {kind !== "blocked" && (
                  <ActionButton
                    action={blockPerson.bind(null, person.id)}
                    className="btn btn-danger"
                    confirm={`Block ${person.displayName}? You will not see each other anywhere on Kindred. They are not told.`}
                  >
                    Block
                  </ActionButton>
                )}
              </>
            )}
          </div>
        </div>
        {person.bio && <p className="mt-4 leading-relaxed whitespace-pre-wrap">{person.bio}</p>}
        {facts.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted">
            {facts.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-2">
                <Icon size={17} aria-hidden /> {text}
              </li>
            ))}
          </ul>
        )}
        {friends.length > 0 && (
          <div className="mt-5 flex items-center gap-3 border-t border-line pt-4 text-sm text-muted">
            <span className="flex -space-x-2">
              {friends.slice(0, 6).map((friend) => (
                <Link
                  key={friend.id}
                  href={`/u/${friend.username}`}
                  aria-label={friend.displayName}
                  className="rounded-full ring-2 ring-surface"
                >
                  <Avatar person={friend} size={32} />
                </Link>
              ))}
            </span>
            {friends.length} {friends.length === 1 ? "friend" : "friends"}
          </div>
        )}
      </header>
      {(kind === "self" || kind === "friends") && (
        <div className="mb-5">
          <Composer
            placeholder={kind === "self" ? "Write something" : `Write to ${firstName}`}
            wallOwnerId={kind === "self" ? undefined : person.id}
          />
        </div>
      )}
      <PostList
        {...wall}
        viewer={viewer}
        path={`/u/${person.username}`}
        empty={
          <Empty title="No posts to show">
            {kind === "self" || kind === "friends"
              ? "Be the first to write something."
              : `If you are friends, you will see more of what ${firstName} shares.`}
          </Empty>
        }
      />
    </>
  );
}

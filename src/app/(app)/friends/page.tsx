import { Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { FriendButtons } from "@/components/friend-buttons";
import { Avatar, Empty, PageTitle, Tabs } from "@/components/ui";
import { requireViewer } from "@/server/auth";
import { getRelationship, listFriends, listRequests, type Person, searchPeople, suggestPeople } from "@/server/people";

export const metadata: Metadata = { title: "Friends" };

function PersonRow({ person, note, children }: { person: Person; note?: string; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-3 p-4">
      <Avatar person={person} size={44} />
      <div className="min-w-32 flex-1">
        <Link href={`/u/${person.username}`} className="font-semibold hover:underline">
          {person.displayName}
        </Link>
        <p className="text-sm text-muted">{note ?? `@${person.username}`}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </li>
  );
}

const LIST = "card divide-y divide-line";

export default async function FriendsPage({ searchParams }: PageProps<"/friends">) {
  const viewer = await requireViewer();
  const { view, q } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";
  const [friends, received, sent] = await Promise.all([
    listFriends(viewer.id),
    listRequests(viewer.id, "received"),
    listRequests(viewer.id, "sent"),
  ]);
  const active = view === "requests" || view === "find" ? view : "friends";

  let content: ReactNode;
  if (active === "find") {
    const people = await (query ? searchPeople(viewer.id, query) : suggestPeople(viewer.id, 20));
    const kinds = await Promise.all(people.map((person) => getRelationship(viewer.id, person.id)));
    content = (
      <>
        <search>
          <form className="mb-5 flex gap-2">
            <input type="hidden" name="view" value="find" />
            <input
              type="search"
              name="q"
              defaultValue={query}
              placeholder="Name or username"
              aria-label="Search people"
              className="field"
            />
            <button type="submit" className="btn btn-primary min-h-11">
              <Search size={18} aria-hidden /> Search
            </button>
          </form>
        </search>
        {people.length ? (
          <ul className={LIST}>
            {people.map((person, i) => (
              <PersonRow
                key={person.id}
                person={person}
                note={`@${person.username}${person.mutual ? ` · ${person.mutual} mutual` : ""}`}
              >
                <FriendButtons id={person.id} kind="none" {...kinds[i]} />
              </PersonRow>
            ))}
          </ul>
        ) : (
          <Empty title={query ? `Nobody matches “${query}”` : "You already know everyone here"}>
            {query && "Check the spelling, or try their username."}
          </Empty>
        )}
      </>
    );
  } else if (active === "requests") {
    content =
      received.length + sent.length === 0 ? (
        <Empty title="No requests waiting" />
      ) : (
        <div className="space-y-6">
          {received.length > 0 && (
            <ul className={LIST}>
              {received.map((person) => (
                <PersonRow key={person.id} person={person}>
                  <FriendButtons id={person.id} kind="received" />
                </PersonRow>
              ))}
            </ul>
          )}
          {sent.length > 0 && (
            <section>
              <h2 className="mb-2 text-lg">Sent by you</h2>
              <ul className={LIST}>
                {sent.map((person) => (
                  <PersonRow key={person.id} person={person}>
                    <FriendButtons id={person.id} kind="sent" />
                  </PersonRow>
                ))}
              </ul>
            </section>
          )}
        </div>
      );
  } else {
    content = friends.length ? (
      <ul className={LIST}>
        {friends.map((person) => (
          <PersonRow key={person.id} person={person}>
            <FriendButtons id={person.id} kind="friends" circle={person.circle} />
          </PersonRow>
        ))}
      </ul>
    ) : (
      <Empty title="No friends here yet">
        <Link href="/friends?view=find" className="link">
          Find people you know
        </Link>
      </Empty>
    );
  }

  return (
    <>
      <PageTitle title="Friends">
        Posts you share with Family reach only the people you put in that circle. They are not told which circle they
        are in.
      </PageTitle>
      <Tabs
        tabs={[
          { href: "/friends", label: "Your friends", active: active === "friends" },
          { href: "/friends?view=requests", label: "Requests", active: active === "requests", count: received.length },
          { href: "/friends?view=find", label: "Find people", active: active === "find" },
        ]}
      />
      {content}
    </>
  );
}

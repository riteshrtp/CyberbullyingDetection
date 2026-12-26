import Link from "next/link";
import { ActionButton, ActionSelect } from "@/components/action-button";
import { Avatar, Empty } from "@/components/ui";
import { changeRole, changeSuspension } from "@/server/actions/admin";
import { requireModerator } from "@/server/auth";
import { searchAllUsers } from "@/server/people";

export default async function PeoplePage({ searchParams }: PageProps<"/admin/people">) {
  const viewer = await requireModerator();
  const { q } = await searchParams;
  const query = typeof q === "string" ? q : "";
  const people = await searchAllUsers(query);
  const isAdmin = viewer.role === "admin";
  return (
    <>
      <search>
        <form className="mb-5 flex max-w-md gap-2">
          <input
            type="search"
            name="q"
            defaultValue={query}
            placeholder="Name, username or email"
            aria-label="Search people"
            className="field"
          />
          <button type="submit" className="btn btn-primary min-h-11">
            Search
          </button>
        </form>
      </search>
      {people.length === 0 ? (
        <Empty title="Nobody matches" />
      ) : (
        <ul className="card divide-y divide-line">
          {people.map((person) => (
            <li key={person.id} className="flex flex-wrap items-center gap-3 p-4">
              <Avatar person={person} />
              <div className="min-w-40 flex-1">
                <Link href={`/u/${person.username}`} className="font-semibold hover:underline">
                  {person.displayName}
                </Link>
                <p className="text-sm break-words text-muted">
                  @{person.username}
                  {isAdmin && ` · ${person.email}`}
                  {person.removed > 0 && ` · ${person.removed} removed`}
                </p>
              </div>
              {person.suspendedAt && (
                <span className="rounded-full bg-danger-soft px-3 py-1 text-sm font-semibold">Suspended</span>
              )}
              {person.id === viewer.id ? (
                <span className="text-sm text-muted">You ({person.role})</span>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {isAdmin ? (
                    <ActionSelect
                      action={changeRole.bind(null, person.id)}
                      value={person.role}
                      options={{ member: "Member", moderator: "Moderator", admin: "Administrator" }}
                      label={`Role of ${person.displayName}`}
                    />
                  ) : (
                    person.role !== "member" && <span className="text-sm text-muted capitalize">{person.role}</span>
                  )}
                  {(isAdmin || person.role === "member") && (
                    <ActionButton
                      action={changeSuspension.bind(null, person.id, !person.suspendedAt)}
                      className={person.suspendedAt ? "btn btn-quiet" : "btn btn-danger"}
                      confirm={
                        person.suspendedAt
                          ? undefined
                          : `Suspend ${person.displayName}? They are signed out and their posts are hidden.`
                      }
                    >
                      {person.suspendedAt ? "Restore" : "Suspend"}
                    </ActionButton>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

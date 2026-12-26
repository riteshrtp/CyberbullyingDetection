import { Bell, House, Image as ImageIcon, LogOut, Settings, ShieldCheck, ShieldUser, Users } from "lucide-react";
import Link from "next/link";
import { ActionButton } from "@/components/action-button";
import { NavLink } from "@/components/nav-link";
import { Avatar, Brand } from "@/components/ui";
import { logout } from "@/server/actions/account";
import { sendRequest } from "@/server/actions/social";
import { isModerator, requireViewer } from "@/server/auth";
import { listWallAsks, openCaseCount } from "@/server/moderation";
import { unreadCount } from "@/server/notify";
import { listRequests, suggestPeople } from "@/server/people";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await requireViewer();
  const [unread, requests, asks, open, suggestions] = await Promise.all([
    unreadCount(viewer.id),
    listRequests(viewer.id, "received"),
    listWallAsks(viewer.id),
    isModerator(viewer) ? openCaseCount() : 0,
    suggestPeople(viewer.id, 4),
  ]);
  const home = { href: "/feed", icon: <House size={21} />, label: "Feed" };
  const photos = { href: "/photos", icon: <ImageIcon size={21} />, label: "Photos" };
  const friends = { href: "/friends", icon: <Users size={21} />, label: "Friends", count: requests.length };
  const alerts = { href: "/notifications", icon: <Bell size={21} />, label: "Activity", count: unread };
  const safety = { href: "/safety", icon: <ShieldCheck size={21} />, label: "Safety", count: asks.length };
  const settings = { href: "/settings", icon: <Settings size={21} />, label: "Settings" };
  const admin = { href: "/admin", icon: <ShieldUser size={21} />, label: "Moderation", count: open };

  const profile = (
    <Link href={`/u/${viewer.username}`} className="flex min-w-0 items-center gap-3 rounded-full p-2 hover:bg-surface">
      <Avatar person={viewer} />
      <span className="min-w-0">
        <span className="block truncate font-semibold">{viewer.displayName}</span>
        <span className="block truncate text-sm text-muted">@{viewer.username}</span>
      </span>
    </Link>
  );

  return (
    <div className="mx-auto grid max-w-7xl md:grid-cols-[15rem_minmax(0,1fr)] xl:grid-cols-[15rem_minmax(0,1fr)_18rem]">
      <a href="#content" className="btn btn-primary fixed top-2 left-2 z-50 -translate-y-20 focus:translate-y-0">
        Skip to content
      </a>
      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto px-4 py-6 md:flex">
        <div className="px-3">
          <Brand href="/feed" />
        </div>
        <nav aria-label="Main" className="flex flex-col gap-1">
          {[home, photos, friends, alerts, safety, settings].map((item) => (
            <NavLink key={item.href} {...item} />
          ))}
          {isModerator(viewer) && <NavLink {...admin} />}
        </nav>
        <div className="mt-auto space-y-1">
          {profile}
          <form action={logout}>
            <button
              type="submit"
              className="flex min-h-11 w-full items-center gap-3 rounded-full px-4 font-medium text-muted hover:bg-surface hover:text-ink"
            >
              <LogOut size={21} /> Sign out
            </button>
          </form>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="flex items-center justify-between border-b border-line bg-surface px-4 py-2.5 md:hidden">
          <Brand href="/feed" />
          <nav aria-label="Account" className="flex items-center">
            {isModerator(viewer) && (
              <Link href="/admin" aria-label="Moderation" className="grid size-11 place-items-center">
                <ShieldUser size={22} />
              </Link>
            )}
            <Link href="/settings" aria-label="Settings" className="grid size-11 place-items-center">
              <Settings size={22} />
            </Link>
            <Link href={`/u/${viewer.username}`} aria-label="Your profile" className="ml-1">
              <Avatar person={viewer} size={36} />
            </Link>
          </nav>
        </header>
        <main id="content" className="mx-auto max-w-2xl px-4 pt-6 pb-28 has-data-wide:max-w-5xl md:pb-12">
          {children}
        </main>
      </div>

      <aside className="sticky top-0 hidden h-dvh overflow-y-auto px-4 py-6 xl:block">
        {suggestions.length > 0 && (
          <section className="card p-4">
            <h2 className="mb-3 text-base">People you may know</h2>
            <ul className="space-y-4">
              {suggestions.map((person) => (
                <li key={person.id} className="flex items-center gap-3">
                  <Avatar person={person} size={36} />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={`/u/${person.username}`}
                      className="block truncate text-sm font-semibold hover:underline"
                    >
                      {person.displayName}
                    </Link>
                    <p className="truncate text-xs text-muted">
                      {person.mutual ? `${person.mutual} mutual` : `@${person.username}`}
                    </p>
                  </div>
                  <ActionButton
                    action={sendRequest.bind(null, person.id)}
                    aria-label={`Add ${person.displayName} as a friend`}
                    className="btn btn-quiet px-3"
                  >
                    Add
                  </ActionButton>
                </li>
              ))}
            </ul>
          </section>
        )}
      </aside>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        {[home, photos, friends, alerts, safety].map((item) => (
          <NavLink key={item.href} {...item} bar />
        ))}
      </nav>
    </div>
  );
}

import Link from "next/link";
import { Demo } from "@/components/demo";
import { Brand } from "@/components/ui";
import { getViewer } from "@/server/auth";

const OUTCOMES = [
  {
    title: "Most messages just post",
    text: "Swearing about the traffic is fine. So is talking about who you are, or saying what someone did to you.",
    mark: "bg-primary",
  },
  {
    title: "Unsure ones wait for a person",
    text: "On your own wall, you decide whether to accept it. Everywhere else, a moderator does.",
    mark: "bg-sun",
  },
  {
    title: "Clear abuse never arrives",
    text: "The other person is not notified. The author sees the exact words that stopped it and can appeal once.",
    mark: "bg-danger",
  },
];

export default async function HomePage() {
  const viewer = await getViewer();
  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <header className="flex items-center justify-between py-5">
        <Brand />
        <nav className="flex items-center gap-2">
          {viewer ? (
            <Link href="/feed" className="btn btn-primary">
              Open Kindred
            </Link>
          ) : (
            <>
              <Link href="/login" className="btn">
                Sign in
              </Link>
              <Link href="/register" className="btn btn-primary">
                Join
              </Link>
            </>
          )}
        </nav>
      </header>
      <main>
        <section className="grid items-center gap-10 py-10 lg:grid-cols-[1fr_1.1fr] lg:gap-16 lg:py-20">
          <div>
            <h1 className="text-5xl leading-[0.98] font-bold sm:text-6xl lg:text-7xl">
              Say it like they are in the room.
            </h1>
            <p className="mt-6 max-w-md text-lg leading-relaxed text-muted">
              Kindred is a small social network for friends and family. It reads each message the way the other person
              would, and steps in before the hurtful ones reach them.
            </p>
            {!viewer && (
              <Link href="/register" className="btn btn-primary mt-8 min-h-12 px-6 text-base">
                Create an account
              </Link>
            )}
          </div>
          <Demo />
        </section>
        <section className="grid gap-8 border-t border-line py-14 md:grid-cols-3">
          {OUTCOMES.map((outcome) => (
            <div key={outcome.title}>
              <span aria-hidden className={`mb-4 block h-1.5 w-12 rounded-full ${outcome.mark}`} />
              <h2 className="text-xl">{outcome.title}</h2>
              <p className="mt-2 leading-relaxed text-muted">{outcome.text}</p>
            </div>
          ))}
        </section>
      </main>
      <footer className="border-t border-line py-8 text-sm text-muted">
        Software makes mistakes about tone. On Kindred, a person can always overrule it.
      </footer>
    </div>
  );
}

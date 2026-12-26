import type { Metadata } from "next";
import { DeleteForm, EmailForm, PasswordForm, ProfileForm } from "@/components/settings-forms";
import { PageTitle } from "@/components/ui";
import { logout } from "@/server/actions/account";
import { requireViewer } from "@/server/auth";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const viewer = await requireViewer();
  const { displayName, username, avatarId, bio, school, university, employer } = viewer;
  const section = "card p-5 sm:p-6";
  return (
    <>
      <PageTitle title="Settings" />
      <div className="space-y-5">
        <section className={section}>
          <h2 className="mb-4 text-xl">Profile</h2>
          <ProfileForm profile={{ displayName, username, avatarId, bio, school, university, employer }} />
        </section>
        <section className={section}>
          <h2 className="mb-4 text-xl">Email</h2>
          <EmailForm email={viewer.email} />
        </section>
        <section className={section}>
          <h2 className="mb-4 text-xl">Password</h2>
          <PasswordForm />
        </section>
        <section className={section}>
          <h2 className="mb-1 text-xl">Delete account</h2>
          <p className="mb-4 text-muted">
            Removes your profile, posts, photos, comments and friendships. This cannot be undone.
          </p>
          <DeleteForm />
        </section>
        <form action={logout} className="md:hidden">
          <button type="submit" className="btn btn-quiet w-full">
            Sign out
          </button>
        </form>
      </div>
    </>
  );
}

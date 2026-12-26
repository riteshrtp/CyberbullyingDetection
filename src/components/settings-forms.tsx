"use client";

import { changeEmail, changePassword, deleteAccount, updateProfile } from "@/server/actions/account";
import { ActionForm } from "./form";
import { Avatar, Field } from "./ui";

type Profile = {
  displayName: string;
  username: string;
  avatarId: string | null;
  bio: string;
  school: string;
  university: string;
  employer: string;
};

export function ProfileForm({ profile }: { profile: Profile }) {
  return (
    <ActionForm action={updateProfile} submit="Save profile">
      {({ errors, values }) => {
        const value = (name: keyof Profile) => values?.[name] ?? profile[name] ?? "";
        return (
          <>
            <div className="flex items-center gap-4">
              <Avatar person={profile} size={64} />
              <div className="min-w-0">
                <label htmlFor="avatar" className="mb-1 block text-sm font-semibold">
                  Profile photo
                </label>
                <input id="avatar" name="avatar" type="file" accept="image/*" className="max-w-full text-sm" />
              </div>
            </div>
            <Field
              label="Name"
              name="displayName"
              defaultValue={value("displayName")}
              error={errors?.displayName}
              required
            />
            <div>
              <label htmlFor="bio" className="mb-1.5 block text-sm font-semibold">
                About you
              </label>
              <textarea id="bio" name="bio" rows={3} maxLength={280} defaultValue={value("bio")} className="field" />
              {errors?.bio && <p className="mt-1.5 text-sm text-danger">{errors.bio}</p>}
            </div>
            <Field label="School" name="school" defaultValue={value("school")} error={errors?.school} />
            <Field label="University" name="university" defaultValue={value("university")} error={errors?.university} />
            <Field label="Work" name="employer" defaultValue={value("employer")} error={errors?.employer} />
          </>
        );
      }}
    </ActionForm>
  );
}

export function EmailForm({ email }: { email: string }) {
  return (
    <ActionForm action={changeEmail} submit="Save email">
      {({ errors }) => (
        <>
          <Field label="Email" name="email" type="email" defaultValue={email} error={errors?.email} required />
          <Field
            label="Current password"
            name="password"
            id="email-password"
            type="password"
            autoComplete="current-password"
            required
          />
        </>
      )}
    </ActionForm>
  );
}

export function PasswordForm() {
  return (
    <ActionForm action={changePassword} submit="Change password">
      {({ errors }) => (
        <>
          <Field label="Current password" name="current" type="password" autoComplete="current-password" required />
          <Field
            label="New password"
            name="password"
            id="new-password"
            type="password"
            autoComplete="new-password"
            hint="At least 10 characters."
            error={errors?.password}
            required
          />
        </>
      )}
    </ActionForm>
  );
}

export function DeleteForm() {
  return (
    <ActionForm
      action={deleteAccount}
      submit="Delete my account for good"
      pendingLabel="Deleting…"
      submitClass="btn btn-danger"
    >
      {() => (
        <Field
          label="Enter your password to confirm"
          name="password"
          id="delete-password"
          type="password"
          autoComplete="current-password"
          required
        />
      )}
    </ActionForm>
  );
}

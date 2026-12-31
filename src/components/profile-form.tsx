"use client";

import { useState, type FormEvent } from "react";
import { profileFields, saveProfile, useProfile, type Profile, type ProfileField } from "@/lib/profile";

const hints: Partial<Record<ProfileField, string>> = { department: "For example, CSE", batch: "Number only", section: "For example, B" };

export function ProfileForm() {
  const profile = useProfile();
  const [message, setMessage] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const next = Object.fromEntries(
      Object.keys(profileFields).map((field) => [field, String(data.get(field) ?? "").trim()]),
    ) as Profile;
    setMessage(saveProfile(next) ? "Saved on this device." : "Your browser blocked saving. Check its storage settings.");
  }

  return (
    <form key={profile ? "ready" : "loading"} onSubmit={submit} onChange={() => setMessage("")} className="max-w-2xl">
      <fieldset disabled={!profile} className="grid gap-5 sm:grid-cols-2">
        {(Object.keys(profileFields) as ProfileField[]).map((field) => (
          <div key={field} className={field === "name" ? "sm:col-span-2" : ""}>
            <label htmlFor={field} className="font-medium">{profileFields[field]}</label>
            <input
              id={field}
              name={field}
              defaultValue={profile?.[field]}
              autoComplete={field === "name" ? "name" : "off"}
              aria-describedby={hints[field] && `${field}-hint`}
              className="field mt-1"
            />
            {hints[field] && <p id={`${field}-hint`} className="mt-1 text-sm text-muted">{hints[field]}</p>}
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-4 sm:col-span-2">
          <button className="btn">Save profile</button>
          <p role="status">{message}</p>
        </div>
      </fieldset>
    </form>
  );
}

"use client";

import { profileFields, useProfile, type ProfileField } from "@/lib/profile";

export function ProfileUses({ fields }: { fields: ProfileField[] }) {
  const profile = useProfile();
  return (
    <dl className="mt-4 divide-y divide-line border-y border-line">
      {fields.map((field) => (
        <div key={field} className="flex justify-between gap-4 py-3">
          <dt className="text-muted">{profileFields[field]}</dt>
          <dd className="min-w-0 break-words text-right">{profile ? profile[field] || "Not set" : ""}</dd>
        </div>
      ))}
    </dl>
  );
}

"use client";

import { useMemo } from "react";
import { createStored } from "./storage";

export const profileFields = {
  name: "Full name",
  studentId: "Student ID",
  department: "Department",
  batch: "Batch",
  section: "Section",
} as const;

export type ProfileField = keyof typeof profileFields;
export type Profile = Record<ProfileField, string>;

const stored = createStored("opendiu:profile");
const empty: Profile = { name: "", studentId: "", department: "", batch: "", section: "" };

function parse(raw: string): Profile {
  try {
    const saved = JSON.parse(raw);
    const profile = { ...empty };
    for (const field of Object.keys(empty) as ProfileField[]) {
      if (typeof saved?.[field] === "string") profile[field] = saved[field];
    }
    return profile;
  } catch {
    return empty;
  }
}

/** The shared profile, or null until the browser has loaded it. */
export function useProfile(): Profile | null {
  const raw = stored.useValue();
  return useMemo(() => (raw === null ? null : parse(raw)), [raw]);
}

/** Returns false if the browser refused to store it. */
export function saveProfile(profile: Profile) {
  return stored.save(JSON.stringify(profile));
}

export function describeClass({ department, batch, section }: Profile) {
  return [department, batch && `Batch ${batch}`, section && `Section ${section}`]
    .filter(Boolean)
    .join(", ");
}

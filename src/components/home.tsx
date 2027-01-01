"use client";

import Link from "next/link";
import { describeClass, useProfile } from "@/lib/profile";
import { useNow } from "@/lib/use-now";
import { Movable } from "./movable";

function greet(hour: number) {
  if (hour >= 4 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 17) return "Good afternoon";
  return "Good evening";
}

/** A short button on phones, where the full sentence would wrap. */
function AddSection() {
  return (
    <Link
      href="/settings#profile"
      className="max-sm:inline-flex max-sm:min-h-11 max-sm:items-center max-sm:rounded-md max-sm:bg-white/60 max-sm:px-5 max-sm:text-base max-sm:font-medium max-sm:text-ink max-sm:text-shadow-none sm:underline sm:decoration-1 sm:underline-offset-4"
    >
      Add your section<span className="max-sm:sr-only">&nbsp;once and every app uses it</span>
    </Link>
  );
}

export function Home() {
  const profile = useProfile();
  const now = useNow();
  const group = profile && describeClass(profile);

  return (
    <main className="relative min-h-80 flex-1">
      {/* Stops at the lawn, so the text can't end up under the dock. */}
      <div className="absolute inset-x-2 top-0 bottom-40 sm:inset-x-4">
        <Movable label="Greeting">
          <div className="text-center">
            <h1 className="text-[min(12vw,3rem)] leading-[1.1] font-medium tracking-tight text-balance break-words sm:text-5xl sm:leading-tight lg:text-6xl">
              {now ? greet(now.getHours()) : "Welcome"}{profile?.name && `, ${profile.name.trim().split(/\s+/)[0]}`}
            </h1>
            <p className="mt-3 min-h-11 text-lg text-balance sm:mt-2 sm:min-h-7">
              {profile && (group || <AddSection />)}
            </p>
          </div>
        </Movable>
      </div>
    </main>
  );
}

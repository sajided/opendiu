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
            <h1 className="text-4xl leading-tight font-medium tracking-tight break-words sm:text-5xl lg:text-6xl">
              {now ? greet(now.getHours()) : "Welcome"}{profile?.name && `, ${profile.name.trim().split(/\s+/)[0]}`}
            </h1>
            <p className="mt-2 min-h-7 text-lg text-balance">
              {profile && (group || <Link href="/settings#profile" className="underline decoration-1 underline-offset-4">Add your section once and every app uses it</Link>)}
            </p>
          </div>
        </Movable>
      </div>
    </main>
  );
}

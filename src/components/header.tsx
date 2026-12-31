"use client";

import Link from "next/link";
import { useNow } from "@/lib/use-now";

export function Header() {
  const now = useNow();
  return (
    <header className="flex h-16 shrink-0 items-center px-5 sm:px-7">
      <Link href="/" className="flex min-h-11 items-center text-lg font-medium">
        OpenDIU
      </Link>
      <time className="ml-auto text-sm">
        {now?.toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true })}
      </time>
    </header>
  );
}

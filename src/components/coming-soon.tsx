import Link from "next/link";
import type { AppManifest } from "@/apps/types";
import { ProfileUses } from "./profile-uses";

export function ComingSoon({ app }: { app: AppManifest }) {
  return (
    <div className="grid gap-12 md:grid-cols-[3fr_2fr]">
      <section>
        <h2 className="text-xl font-medium">Not built yet. Here&apos;s the plan</h2>
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {app.plan.map((item) => <li key={item} className="py-3">{item}</li>)}
        </ul>
      </section>
      <section>
        <h2 className="text-xl font-medium">Uses your profile</h2>
        <ProfileUses fields={app.uses} />
        <Link href="/settings#profile" className="btn mt-6">Edit profile</Link>
      </section>
    </div>
  );
}

import type { ReactNode } from "react";
import type { AppManifest } from "@/apps/types";

type Props = { children: ReactNode } & ({ app: AppManifest } | { title: string; summary: string });

/** Page layout with a heading. Pass an app's manifest, or a title and summary for system pages. */
export function AppFrame({ children, ...props }: Props) {
  const { title, summary } = "app" in props ? { title: props.app.name, summary: props.app.summary } : props;
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-5 pt-8 pb-60 sm:px-7 sm:pt-14">
      <h1 className="text-4xl leading-tight font-medium tracking-tight sm:text-6xl">{title}</h1>
      <p className="mt-3 text-lg">{summary}</p>
      <div className="mt-10 sm:mt-14">{children}</div>
    </main>
  );
}

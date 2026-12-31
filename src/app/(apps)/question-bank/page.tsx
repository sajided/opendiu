import type { Metadata } from "next";
import { AppFrame } from "@/components/app-frame";
import { ComingSoon } from "@/components/coming-soon";
import { manifest } from "./manifest";

export const metadata: Metadata = { title: manifest.name, description: manifest.summary };

export default function Page() {
  return (
    <AppFrame app={manifest}>
      <ComingSoon app={manifest} />
    </AppFrame>
  );
}

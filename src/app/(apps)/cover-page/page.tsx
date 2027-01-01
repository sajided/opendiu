import type { Metadata } from "next";
import { AppFrame } from "@/components/app-frame";
import { CoverPage } from "./cover-page";
import { manifest } from "./manifest";

export const metadata: Metadata = { title: manifest.name, description: manifest.summary };

export default function Page() {
  return (
    <AppFrame app={manifest}>
      <CoverPage />
    </AppFrame>
  );
}

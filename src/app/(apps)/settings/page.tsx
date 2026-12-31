import type { Metadata } from "next";
import { AppFrame } from "@/components/app-frame";
import { CampusArt } from "@/components/campus-art";
import { manifest } from "./manifest";
import { SettingsPanel } from "./settings-panel";

export const metadata: Metadata = { title: manifest.name, description: manifest.summary };

export default function Page() {
  return (
    <AppFrame app={manifest}>
      <SettingsPanel campus={<CampusArt viewBox="155 188 480 300" className="size-full" />} />
    </AppFrame>
  );
}

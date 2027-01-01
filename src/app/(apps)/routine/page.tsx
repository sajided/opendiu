import type { Metadata } from "next";
import { AppFrame } from "@/components/app-frame";
import { manifest } from "./manifest";
import { RoutinePanel } from "./routine-panel";

export const metadata: Metadata = { title: manifest.name, description: manifest.summary };

export default function Page() {
  return (
    <AppFrame app={manifest}>
      <RoutinePanel />
    </AppFrame>
  );
}

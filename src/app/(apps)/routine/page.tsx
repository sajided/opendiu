import type { Metadata } from "next";
import { AppFrame } from "@/components/app-frame";
import { ComingSoon } from "@/components/coming-soon";
import { routineFiles } from "./data";
import { manifest } from "./manifest";
import { RoutinePanel } from "./routine-panel";

export const metadata: Metadata = { title: manifest.name, description: manifest.summary };

export default function Page() {
  return (
    <AppFrame app={manifest}>
      {routineFiles.length === 0 ? <ComingSoon app={manifest} /> : <RoutinePanel />}
    </AppFrame>
  );
}

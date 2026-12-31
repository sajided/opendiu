import type { AppManifest } from "./types";
import { manifest as coverPage } from "@/app/(apps)/cover-page/manifest";
import { manifest as questionBank } from "@/app/(apps)/question-bank/manifest";
import { manifest as routine } from "@/app/(apps)/routine/manifest";
import { manifest as settings } from "@/app/(apps)/settings/manifest";

/** Every app in OpenDIU, in launcher order. Add yours here. */
export const apps: AppManifest[] = [routine, coverPage, questionBank, settings];

export function searchApps(query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return apps.filter((app) => {
    const text = [app.name, app.summary, ...app.keywords].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  });
}

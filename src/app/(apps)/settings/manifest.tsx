import type { AppManifest } from "@/apps/types";

export const manifest: AppManifest = {
  id: "settings",
  name: "Settings",
  summary: "Your profile, wallpaper and home screen",
  keywords: ["profile", "name", "student id", "department", "batch", "section", "wallpaper", "background", "photo", "upload", "reframe", "zoom", "greeting", "preferences"],
  status: "ready",
  tile: { background: "#6e6b67", foreground: "#ffffff" },
  uses: [],
  plan: [],
  Icon: (props) => (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="4.5" strokeLinecap="round" aria-hidden {...props}>
      <path d="M7 15h18M37 15h4M7 33h4M23 33h18" />
      <circle cx="31" cy="15" r="5.500" />
      <circle cx="17" cy="33" r="5.500" />
    </svg>
  ),
};

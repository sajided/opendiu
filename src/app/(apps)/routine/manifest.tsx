import type { AppManifest } from "@/apps/types";

export const manifest: AppManifest = {
  id: "routine",
  name: "Routine",
  summary: "Your classes, rooms and teachers for the week",
  keywords: ["class", "schedule", "timetable", "room", "free room", "teacher"],
  status: "soon",
  tile: { background: "#0b5cff", foreground: "#ffffff" },
  uses: ["department", "batch", "section"],
  plan: [
    "See today's classes and what's next",
    "Find a free room right now",
    "Look up a teacher's schedule",
    "Export your week to a calendar",
  ],
  Icon: (props) => (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...props}>
      <rect x="8" y="11" width="32" height="29" rx="6" />
      <path d="M8 20.500h32M17 7v7M31 7v7M16 28h7M16 33.500h14" />
    </svg>
  ),
};

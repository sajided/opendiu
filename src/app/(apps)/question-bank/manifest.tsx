import type { AppManifest } from "@/apps/types";

export const manifest: AppManifest = {
  id: "question-bank",
  name: "Question bank",
  summary: "Past mid and final questions, sorted by course",
  keywords: ["qns", "qn bank", "questions", "mid", "final", "exam", "past papers"],
  status: "soon",
  tile: { background: "#141414", foreground: "#ffc931" },
  uses: ["department"],
  plan: [
    "Browse by department, course and semester",
    "Filter by mid or final, and by teacher",
    "Upload a photo or PDF of a paper",
    "Moderators check uploads before they appear",
  ],
  Icon: (props) => (
    <svg viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" aria-hidden {...props}>
      <path d="M15.500 17.500a8.500 8.500 0 1 1 13 7.200c-3 1.900-4.500 3.300-4.500 6.300M24 39.500h.01" />
    </svg>
  ),
};

import type { AppManifest } from "@/apps/types";

export const manifest: AppManifest = {
  id: "cover-page",
  name: "Cover page",
  summary: "Make an assignment, lab report or project cover as a PDF",
  keywords: ["coverpage", "generator", "assignment", "lab report", "project", "pdf"],
  status: "soon",
  tile: { background: "#ffffff", foreground: "#ff5a36" },
  uses: ["name", "studentId", "department", "batch", "section"],
  plan: [
    "Choose assignment, lab report or project",
    "Your details are filled in from your profile",
    "Preview the page as you type",
    "Download a print-ready A4 PDF",
  ],
  Icon: (props) => (
    <svg viewBox="0 0 48 48" fill="currentColor" aria-hidden {...props}>
      <path d="M13 5h15v8a4 4 0 0 0 4 4h8v21a5 5 0 0 1-5 5H13a5 5 0 0 1-5-5V10a5 5 0 0 1 5-5Z" />
      <path d="M31.500 5.500 39.500 13.500h-6a2 2 0 0 1-2-2Z" opacity=".55" />
      <path d="M17 26h14M20 33h8" stroke="#fff" strokeWidth="3.5" strokeLinecap="round" />
    </svg>
  ),
};

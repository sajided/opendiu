> **This is the plan, not the current state.** The [README](../README.md) lists what works today. Paths and tools below that aren't in the repository yet are still to be built.

# OpenDIU — Blueprint, Philosophy & Approach

> A fast, zero-cost, open-source hub for Daffodil International University students across **all departments**—built, converted to text, and maintained 100% by students via GitHub Pull Requests.

---

## 1. Core Philosophy
* **PDFs → Text First:** Every campus PDF (routines, past questions, syllabi, notices) is converted into clean **Markdown or JSON** right inside the repo. That makes everything instantly searchable, diffable in Pull Requests, mobile-friendly, and free to host forever.
* **GitHub PRs Only, Zero Auth:** No login systems, no databases, no admin dashboards. Anyone can browse freely with zero sign-in, and anyone can contribute by opening a Pull Request.
* **All Departments from Day One:** The folder structure scales cleanly across every DIU department (`cse`, `swe`, `bba`, `eee`, `pharmacy`, `english`, etc.) so any student can immediately open a PR for their own department.
* **Client-Side First & Zero-Cost:** Heavy tools (cover page generation, document scanning, PDF merging) run 100% in the browser. Everything else builds statically from Git.
* **Zero Single Point of Failure:** No database to pause, no storage bucket to expire, no API keys to rotate. Founders graduate; the repo keeps running.

---

## 2. Core Features (v1 Scope)

### 1. Routine Scraper & Visual Grid (DIUSync-style)
* **What it does:** Converts multi-page department routine PDFs into structured JSON inside `/data/routines/<dept>/`. Displays a clean, mobile-first timetable filterable by **Batch + Section** or **Teacher Initial**.
* **Key UX:**
  * Saves your department, batch, and section in `localStorage` so it opens straight to your classes.
  * "Today's Classes" view highlighting current class, next room, and free gaps.
  * 1-click `.ics` Calendar export and PNG lock-screen export.
* **How it runs:** Scheduled/manual **GitHub Action** (or local script) parses PDFs (`pdfplumber` / `pdfjs-dist`) → outputs clean JSON → committed via PR.

### 2. DIU Cover Page Generator
* **What it does:** Generates official DIU cover pages (**Theory Assignment**, **Lab Report**, **Final Lab Report**, **Index**) with standard marking rubrics.
* **Key UX:** Auto-saves student Name, ID, Batch, Section, and Department in `localStorage`. Auto-fills Course Title and Teacher Name/Designation from `/data/academics/<dept>/`.
* **How it runs:** 100% client-side using `pdf-lib`.

### 3. CamScanner-Style Doc Scanner (Merged with Cover Page)
* **What it does:** Snap photos of handwritten lab pages, drag 4 corners to crop/deskew, apply crisp B&W document filters, and **merge them directly behind the generated DIU cover page** into one compressed `<ID>_<CourseCode>_Assignment.pdf`.
* **How it runs:** 100% client-side using HTML5 Canvas / `opencv.js` + `pdf-lib`. Zero server uploads, instant speed, total privacy.

### 4. qnsbankDIU (Text-First Question & Note Bank)
* **What it does:** A searchable archive of **mid-term**, **final**, and **quiz** past papers converted from PDFs/photos into clean **Markdown** (with optional KaTeX math and ASCII/SVG diagrams).
* **Key UX:**
  * Instant full-text search across every department, course code (e.g., `CSE-112`), semester (e.g., `Fall '26`), and faculty initial.
  * Clean frontmatter metadata (`courseCode`, `semester`, `examType`, `facultyInitial`, `verified`).
  * Readable directly on mobile without pinching and zooming a giant blurry PDF.
* **How it runs:** Pure Markdown files in `/data/qnsbank/<dept>/<courseCode>/` indexed at build time by Next.js.

---

## 3. Repository Structure (All-Dept, Text-First)

```text
opendiu/
├── data/
│   ├── routines/
│   │   ├── cse/
│   │   │   └── fall-2026.json
│   │   ├── swe/
│   │   ├── bba/
│   │   └── ...
│   ├── academics/
│   │   ├── cse/
│   │   │   ├── courses.json
│   │   │   └── faculty.json
│   │   └── ...
│   └── qnsbank/
│       ├── cse/
│       │   └── cse-112/
│       │       └── fall-2026-mid.md
│       └── ...
├── scripts/
│   ├── parse-routine.py        # PDF -> JSON converter
│   └── validate-data.ts        # Zod + frontmatter validator on every PR
├── .github/
│   └── workflows/
│       └── validate.yml        # Auto-checks PRs before merge
└── src/                        # Next.js static frontend + client PDF tools
```

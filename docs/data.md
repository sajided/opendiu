# Data

**Status: planned.** The `data/` folder, the converter and the validator described here don't exist yet. The layout comes from the [blueprint](blueprint.md).

OpenDIU will keep campus information as text in this repository, not as PDFs. Text can be searched, read on a phone and reviewed line by line in a pull request.

## Where files will go

| Data | Path | Format |
| --- | --- | --- |
| Class routines | `data/routines/<dept>/fall-2026.json` | JSON |
| Courses | `data/academics/<dept>/courses.json` | JSON |
| Teachers | `data/academics/<dept>/faculty.json` | JSON |
| Past papers | `data/qnsbank/<dept>/<course>/fall-2026-mid.md` | Markdown |

Folder and file names are lowercase, with hyphens: `cse`, `cse-112`, `fall-2026`.

## Past papers

Each paper will be one Markdown file that starts with these fields:

| Field | Meaning |
| --- | --- |
| `courseCode` | Course code, such as `CSE-112` |
| `semester` | Semester the exam was held, such as `Fall '26` |
| `examType` | Mid-term, final or quiz |
| `facultyInitial` | Initial of the teacher who set the paper |
| `verified` | Whether someone has checked the text against the original |

The questions follow as normal Markdown. Maths can use KaTeX, and diagrams can be ASCII or SVG.

## What not to submit

- Papers from an exam that hasn't finished for every section
- Anything you aren't allowed to share
- Student names, IDs, marks, or handwritten answers
- Teachers' personal phone numbers, home addresses or other private details

Git keeps old versions, so deleting a file later doesn't fully remove it. Check before you open the pull request.

## Still to decide

- The exact JSON fields for routines, courses and teachers
- The allowed values for `examType` and `semester`
- How a paper becomes `verified`, and by whom
- How the university or a teacher can ask for something to be removed

Open an issue if you want to work on one of these.

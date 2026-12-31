# Question bank

A searchable collection of past mid-term, final and quiz papers, stored as text so they are easy to read on a phone.

**Status: planned.** The page only shows a list of what's coming. There are no papers in the repository yet.

## First version

- Browse by department, course and semester
- Filter by exam type and by teacher
- Search the full text of every paper
- Show whether a paper's text has been checked against the original

## How papers are added

Only through GitHub pull requests. The app has no upload button, accounts or moderator dashboard. The pull request review is the check before a paper appears.

Each paper is one Markdown file at `data/qnsbank/<dept>/<course>/`. [The data plan](../../../../docs/data.md) lists its fields and what must not be submitted. Read that before adding a paper.

## How it should work

- Build the pages and search index from the Markdown files when the site is built. There is no server to search on.
- Read `department` with `useProfile()` to open on the student's own department.
- Keep the search index small enough for a phone. Splitting it by department is one option.
- Never fill in unreadable text by guessing. Mark it as unreadable.

## Still to decide

- Who can mark a paper as `verified`, and how
- How the university or a teacher can ask for a paper to be removed

## Files

- `manifest.tsx`: name, icon, search words and plan
- `page.tsx`: the page at `/question-bank`

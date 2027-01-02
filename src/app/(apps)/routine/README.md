# Routine

Shows a student's classes, rooms and teachers for the week.

**Status: soon.** The UI shell, static loader and helpers are built, but there is no routine data in the repository yet. The manifest stays `"soon"` until real routine data is added at `data/routines/<dept>/<semester>.json`.

## Implemented

- Renders `<ComingSoon>` while `routineFiles` is empty
- UI shell with My classes (Today and Week), Teachers and Free rooms tabs, loading and empty states
- Semester selector (saved in this browser as `opendiu:routine:semester`) so multiple semesters are never mixed across tabs
- Static loader in `data.ts`, currently empty, with included department and semester lists
- Flexible department matching (punctuation/space normalization plus optional `name` and `aliases` metadata)
- Lab group filter for matched classes, saved in this browser as `opendiu:routine:lab-group`
- Responsive week view: one day at a time with day buttons on phones, wider 3-column grid on desktop
- Unknown-room warning on Free rooms when ongoing classes have no listed room
- `.ics` calendar export for filtered classes using `ics.ts`, with `Asia/Dhaka` times, stable UIDs and explicit semester dates when the loaded routine does not provide them

## First version

- **My class timetable:** today's classes, the next room, free gaps and the full week, for one department, batch and section
- **Teacher lookup:** search by a teacher's initial to see their schedule
- **Free room finder:** see which rooms have no class right now
- **Google Calendar version:** students can see their classes in Google Calendar

## How it should work

- Read `department`, `batch` and `section` with `useProfile()`, so the app opens on the student's own classes. If they aren't set, link to `/settings#profile`.
- Read routines from JSON files at `data/routines/<dept>/`. See [the data plan](../../../../docs/data.md).
- Work out free rooms from the same routine data. A room is only known to be free if every department that uses it has a routine in OpenDIU, so say which departments are included.
- Use `useNow()` for the current time. It returns `null` during prerendering.

## Still to decide

- Whether to add a calendar subscription link or an in-app calendar view later
- The exact JSON fields for a routine
- How holidays, make-up classes and exam weeks are handled

## Files

- `manifest.tsx`: name, icon, search words and plan
- `page.tsx`: the page at `/routine`
- `routine-panel.tsx`: interactive tabs, filters and calendar download
- `data.ts`: static routine loader, empty until real files exist
- `types.ts`: proposed routine JSON shape
- `schedule.ts`: pure filtering and timetable helpers
- `ics.ts`: calendar file generator for `Asia/Dhaka`

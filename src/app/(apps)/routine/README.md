# Routine

Shows a student's classes, rooms and teachers for the week.

**Status: planned.** The page only shows a list of what's coming. There is no routine data in the repository yet.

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

- What the Google Calendar version is: a file to import, a calendar link that students subscribe to, or a calendar-style view inside OpenDIU
- The exact JSON fields for a routine
- How holidays, make-up classes and exam weeks are handled

## Files

- `manifest.tsx`: name, icon, search words and plan
- `page.tsx`: the page at `/routine`

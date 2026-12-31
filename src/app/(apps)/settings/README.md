# Settings

Holds the student's profile and the look of the home screen.

**Status: working.**

## What it does

- **Profile:** saves name, student ID, department, batch and section once, for every app to use
- **Wallpaper:** switches between the campus drawing and the student's own photo, and lets them move and zoom either one
- **Greeting:** puts the home screen greeting back after it has been dragged

## How it works

- Everything stays in the browser. The photo is kept in IndexedDB and the rest in `localStorage`. The [architecture page](../../../../docs/architecture.md) lists every key.
- **Move and zoom** opens the home screen, where the editor runs.
- Other apps link to `/settings#profile` when details are missing. Keep that `id` on the profile section.
- To add a profile field, edit `profileFields`, and the `empty` profile next to it, in `src/lib/profile.ts`. The form picks it up from there.

Only add settings that affect more than one app. A setting for one app belongs inside that app.

## Files

- `manifest.tsx`: name, icon and search words
- `page.tsx`: the page at `/settings`
- `settings-panel.tsx`: the interactive part of the page
- `src/components/profile-form.tsx`: the profile form
- `src/lib/profile.ts` and `src/lib/wallpaper.ts`: saving and loading

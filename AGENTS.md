# Guide for coding agents

OpenDIU is a set of free student apps for Daffodil International University, in one Next.js web app. Students maintain it through pull requests, so write code that a student new to the project can follow.

It is a community project. Never present it as an official university service, and don't use the university's logo in the interface. The only exception is the covers that the Cover page app generates.

## Read first

- `README.md`: what works today and what is only planned
- `CONTRIBUTING.md`: how changes are made and submitted
- `DESIGN.md`: how everything looks and behaves. Read it before any interface change.
- `docs/architecture.md`: folders, app registration and browser storage
- `src/app/(apps)/<id>/README.md`: what that app is for and what is undecided. It takes priority over the blueprint.
- `docs/blueprint.md`: the plan for each app. It describes things that don't exist yet, so check the code before relying on a path or tool it names.
- `docs/testing.md`: what to check before calling a change finished
- `docs/deployment.md`: how the site is published. Anything pushed to `main` goes live.
- `docs/data.md`: the planned data layout, and what must not be submitted

## Commands

| Command | Use |
| --- | --- |
| `pnpm install` | Install packages. Use pnpm, not npm or yarn. |
| `pnpm dev` | Run at http://localhost:3000 |
| `pnpm lint` | Run ESLint |
| `pnpm build` | Check types and build the static site into `out/` |
| `pnpm preview` | Serve `out/` the way Cloudflare does |

There are no automated tests. Before calling a change finished, run `pnpm lint` and `pnpm build`, then try it in a browser at phone and desktop widths. If you couldn't do one of these, say so.

## Limits that don't bend

- **No backend.** Don't add a database, login, API key, analytics or server-only feature. The site is a static export, so Next.js features that need a server will not work.
- **Personal data stays on the device.** Names, student IDs, photos and documents are never sent anywhere, including to a third-party service.
- **Don't invent campus data.** Routines, courses, teachers and exam questions must come from a real source that the contributor supplied. Mark anything unreadable as unreadable instead of guessing.
- **Ask before adding a package.** Everything ships to students' phones. Try browser features first.

## Where things go

| To do this | Edit this |
| --- | --- |
| Build or change an app | `src/app/(apps)/<id>/` |
| Add an app to the dock and search | `src/apps/registry.ts` |
| Share interface parts between apps | `src/components/` |
| Share logic or saved data | `src/lib/` |
| Change colours or shared classes | `src/app/globals.css` |

Keep code that only one app uses inside that app's folder. `CONTRIBUTING.md` has the steps for adding an app.

## Code patterns

- **Server by default.** Keep `page.tsx` a server component that exports `metadata`. Put interactive parts in a separate `"use client"` file, as `settings/settings-panel.tsx` does.
- **Manifests are shared.** Server pages and the client-side dock both import `manifest.tsx`. Don't add `"use client"` or heavy imports to it.
- **Saved text.** Use `createStored()` from `src/lib/storage.ts`, with a key that starts with `opendiu:`. Don't call `localStorage` directly. `save()` returns `false` when the browser refuses, so tell the user when that happens.
- **Student details.** Read them with `useProfile()`, and list the fields in the manifest's `uses`. Don't ask for the same details again.
- **Null while loading.** `useProfile()`, `useNow()` and a stored `useValue()` return `null` during prerendering. Handle that case. Don't read the time, `window` or storage while rendering.
- **Large files.** Photos and other blobs go in IndexedDB. See `src/lib/wallpaper.ts`.
- **Imports.** Use `@/` for paths under `src/`.

## Interface

- Use the theme colours `ground`, `ink`, `muted` and `line`, and the shared `btn` and `field` classes. The page stays quiet and grey. Strong colour belongs to the dock icons.
- Wrap every app in `<AppFrame>`. It leaves room for the Apps button at the bottom, which opens the dock.
- Draw icons on a 48 by 48 grid with original artwork. Keep at least 3:1 contrast on the tile.
- Everything must work with a keyboard and a screen reader: real buttons and links, labelled fields, and `role="status"` for messages that appear after an action. Make touch targets at least 44 px high (`min-h-11`).
- The site has one light theme. Don't add dark mode styles to a single app.
- Write interface text in short, plain sentences. Say what went wrong and what to do next.

## Finishing a change

- Keep each pull request to one purpose. Leave unrelated code alone.
- When an app starts working, set its `status` to `"ready"` and update the table in `README.md`.
- If you change storage keys, folders or commands, update the matching page in `docs/`.
- Don't commit, push or open a pull request unless the person you're working for asks.
- In the pull request, say what changed and how it was tested.

The sections below are managed by Next.js. Don't edit them; add project guidance above this line.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

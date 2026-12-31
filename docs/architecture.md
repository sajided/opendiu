# Architecture

OpenDIU is a Next.js app using React, TypeScript and Tailwind CSS. Every page is prerendered at build time. There is no backend: anything personal is read and saved in the browser.

## Folders

```text
src/
├── app/
│   ├── (apps)/<id>/    One folder per app: manifest.tsx and page.tsx
│   ├── layout.tsx      Fonts, metadata and the shell around every page
│   ├── page.tsx        Home screen
│   └── globals.css     Colours and shared classes
├── apps/
│   ├── types.ts        What an app manifest contains
│   └── registry.ts     The list of apps, in dock order
├── components/         Shell, dock, home screen and shared interface parts
└── lib/                Profile, wallpaper and browser storage
```

`(apps)` is a route group, so it doesn't appear in the URL. `src/app/(apps)/routine/` is served at `/routine`.

## How an app is registered

Each app describes itself in a manifest: its name, search keywords, icon, colours, and the profile fields it reads. `registry.ts` collects the manifests, and the dock and search are built from that list. Adding an app doesn't require changes to either.

While a manifest's `status` is `"soon"`, search labels the app "Soon". Its page uses `<ComingSoon>` to show the `plan` from the manifest.

## What is saved in the browser

| Data | Where | Key |
| --- | --- | --- |
| Profile: name, student ID, department, batch, section | `localStorage` | `opendiu:profile` |
| Wallpaper choice | `localStorage` | `opendiu:wallpaper` |
| Position and zoom of the photo | `localStorage` | `opendiu:photo-frame` |
| Position and zoom of the campus drawing | `localStorage` | `opendiu:wallpaper-frame` |
| Greeting position | `localStorage` | `opendiu:greeting-position` |
| Wallpaper photo, shrunk to at most 2560 px a side | IndexedDB, database `opendiu` | `photo` |

Use `createStored()` in `src/lib/storage.ts` for any new saved text. It keeps components and open tabs in sync, and reports when the browser refuses to save.

Pages are prerendered before the browser's storage is available. `useProfile()` and `createStored().useValue()` therefore return `null` at first, and components must handle that.

## Hosting

`pnpm build` writes the whole site to `out/` as plain files (`output: "export"` in `next.config.ts`). Any static host can serve that folder.

OpenDIU is set up for Cloudflare Workers. `wrangler.jsonc` tells Cloudflare to publish `out/` and to use the 404 page for unknown addresses. No Worker code runs. Once the repository is connected in the Cloudflare dashboard, every push to `main` builds and publishes the site.

| Cloudflare build setting | Value |
| --- | --- |
| Project name | `opendiu`, the same as in `wrangler.jsonc` |
| Build command | `pnpm build` |
| Deploy command | `npx wrangler deploy` |

To try the built site on your computer, run `pnpm build`, then `pnpm preview`.

### Limits to remember

- Next.js features that need a server don't work, such as server actions, redirects and default image optimisation. `cacheComponents` and `partialPrefetching` can't be used with a static export either.
- Cloudflare's free plan allows 20,000 files per deployment, and 25 MiB per file. Each page creates several files, so plan for this before giving thousands of question papers a page each.

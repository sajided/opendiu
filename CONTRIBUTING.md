# Contributing to OpenDIU

Every change arrives as a pull request. You don't need permission to start, but open an issue first for anything large so nobody builds the same thing twice.

## Make a change

1. Fork the repository and clone your fork.
2. Run `pnpm install`, then `pnpm dev`.
3. Create a branch, make the change and try it at phone width as well as on a desktop.
4. Run the same checks that run on your pull request:

   ```sh
   pnpm lint
   pnpm build
   ```

5. Go through the checklist in [Testing](docs/testing.md).
6. Open a pull request that says what changed and how you tested it. Add a screenshot if it changes how something looks.

This project uses a recent Next.js release whose APIs may differ from tutorials and from what AI assistants remember. After installing, the matching guides are in `node_modules/next/dist/docs/`.

## Build a planned app

Routine, Cover page and Question bank already have a folder, icon and dock tile. To build one:

1. Replace `<ComingSoon>` in `src/app/(apps)/<id>/page.tsx` with your interface.
2. Change `status` in its `manifest.tsx` from `"soon"` to `"ready"`.

Read the `README.md` in the app's folder first. It says what the first version includes and what is still undecided. If it differs from the [blueprint](docs/blueprint.md), follow the app's `README.md`.

## Add a new app

1. Create `src/app/(apps)/<id>/manifest.tsx`. The type in `src/apps/types.ts` explains each field.
2. Create `page.tsx` in the same folder and wrap it in `<AppFrame app={manifest}>`. Copy an existing app to start.
3. Add the manifest to `src/apps/registry.ts`.

The app then appears in the dock and in search, at `/<id>`.

To read the student's details, call `useProfile()` from `src/lib/profile.ts` in a client component. It returns `null` until the browser has loaded the profile.

## Rules for every app

- **No server.** Do the work in the browser. Don't add a database, a login or an API key.
- **No uploads of personal data.** A student's details and documents stay on their device.
- **Match the look.** Follow [DESIGN.md](DESIGN.md). The page is a quiet warm grey and the dock carries the colour. Use the shared `btn` and `field` classes and the colours in `src/app/globals.css`.
- **Use original artwork.** Give each app its own dock colour and icon. Don't use another company's logo.

## Add data for your department

The data folders and checks don't exist yet. [docs/data.md](docs/data.md) describes the planned layout and the decisions still open. Helping to settle those is a useful first contribution.

## License

By contributing, you agree that your code is released under the [MIT License](LICENSE).

# Testing

There are no automated tests yet. Checking a change means running two commands and trying it in a browser.

## 1. Run the checks

```sh
pnpm install
pnpm lint
pnpm build
```

`pnpm lint` finds common mistakes. `pnpm build` checks the types and writes the finished site to `out/`. Both must finish without errors. GitHub runs the same two on every pull request.

## 2. Try it while you work

Run `pnpm dev` and open http://localhost:3000. The page updates as you save.

## 3. Try the finished site

The built site can behave differently from `pnpm dev`, so check it before you open a pull request:

```sh
pnpm build
pnpm preview
```

Open the address it prints, normally http://localhost:8787. This serves `out/` the way Cloudflare does. It needs Node.js 22.19 or newer, and it doesn't publish anything.

Run `pnpm build` again after each change, because `pnpm preview` only shows the last build.

## What to check

For every change:

- [ ] The page you changed works, and so do Home and Settings
- [ ] Nothing scrolls sideways at 360 px wide. In Chrome, open the developer tools and turn on the device toolbar.
- [ ] The Apps button doesn't cover the last item on the page
- [ ] You can do everything with only the keyboard
- [ ] The browser console shows no errors

If you changed the shell, dock, search or saved data, also check:

- [ ] Away from Home, the dock appears with the mouse, by touch and with the keyboard, and hides again
- [ ] Ctrl K or ⌘ K opens search, and Enter opens the selected app
- [ ] A saved profile is still there after a reload, and shows on Home
- [ ] The site works with nothing saved. Use a private window.
- [ ] An unknown address, such as `/nope`, shows the "No app here" page
- [ ] A wallpaper photo can be uploaded, moved and removed

Use made-up names and student IDs, especially in screenshots.

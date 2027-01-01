# Design

How OpenDIU looks and behaves. Follow this so that apps built by different people feel like one product. It describes the design already in the code: if you change the design on purpose, change this file in the same pull request.

## The idea

A quiet, warm-grey page where the dock carries the colour.

- **The page is plain.** Dark text on one grey background, with space and thin lines to separate things.
- **The dock is bright.** App icons are the only strong colour.
- **The home screen is personal.** It has the campus drawing or the student's own photo. Other pages have no background picture.

If a new screen needs decoration to look finished, fix its spacing and wording first.

## Colour

The theme colours are defined in `src/app/globals.css`. Use their Tailwind names, such as `bg-ground` and `text-muted`.

| Name | Value | Use |
| --- | --- | --- |
| `ground` | `#dddbd8` | Page background, and the selected row on white |
| `ink` | `#131313` | Text, main buttons and focus outlines |
| `muted` | `#5c5a57` | Less important text |
| `line` | `#bfbcb8` | Dividers between rows |

- White is for things that float above the page, such as dialogs. `bg-white/60` is for fields and secondary buttons.
- `line` is too faint to be the only outline of a control. Use the `field` class for inputs.
- Don't use an app's dock colour inside its page.
- Don't rely on colour alone. The settings page writes "in use" beside the chosen wallpaper as well as outlining it.
- There is one light theme. Don't add dark mode to a single app.

## Text

The font is Inter Tight, with Anek Bangla for Bangla text. Both are loaded in `src/app/layout.tsx`. Don't add another.

| Text | Classes |
| --- | --- |
| Page title | Set by `<AppFrame>`: `text-4xl`, `sm:text-6xl` |
| Page summary | Set by `<AppFrame>`: `text-lg` |
| Section heading | `text-xl font-medium` |
| Body | Default size |
| Hints and small notes | `text-sm text-muted` |

Use `font-medium` for emphasis, not bold. Write headings in sentence case: "Cover page", not "Cover Page".

## Layout

- Wrap every app in `<AppFrame>`. It sets the title, the page width and the space that keeps content clear of the dock.
- Design for a phone first, then use `sm:`, `md:` and `lg:` for wider screens. Nothing should scroll sideways at 360 px wide.
- Separate sections with space (`space-y-14` in Settings), not boxes.
- Show lists as rows with dividers: `divide-y divide-line border-y border-line`. Don't turn each item into a card.
- Use a card only when the item is a picture or something to choose, such as a wallpaper.
- Wide content such as a timetable needs its own phone layout, such as one day at a time. Don't shrink the text to fit.

## Parts to reuse

| Need | Use |
| --- | --- |
| Page heading and spacing | `<AppFrame>` |
| Main action | `btn` class. One per section where possible |
| Secondary action | The `plain` classes in `settings-panel.tsx` |
| Text input | `field` class, with a visible label above it and any hint below |
| Dock-style icon | `<AppIcon>` |
| App that isn't built yet | `<ComingSoon>` |
| GitHub link and About us button | `<AboutBar>`. The shell already adds it to every page. It opens `<AboutWindow>`, which says that OpenDIU isn't official, so keep that line. |

Corners are `rounded-md` on buttons and fields, `rounded-xl` on pictures and rows, and `rounded-2xl` on dialogs. Only things that float above the page have a shadow.

If two apps need the same new part, put it in `src/components/`.

## App icons

- Draw it yourself on a 48 by 48 grid, using `currentColor`. Don't copy a company's logo or an icon set.
- Use one simple shape that is still clear at about 50 px.
- Pick a flat tile colour that no other app uses, with at least 3:1 contrast against the symbol. No gradients.
- Pink is taken by Home, green by Find, blue by Routine, white by Cover page, black by Question bank and grey by Settings.
- Keep the name short. On phones it sits under the icon.

## Movement

- Only move something in response to the student. No entrance effects or looping animation.
- The dock's hover growth is the one playful effect. Don't add another.
- The dock stays visible on Home. On phones it leaves out the Home icon there, so the other icons can be bigger. On other pages it hides, and returns when the mouse reaches the bottom edge or someone presses "Apps". Anything that appears on hover needs a button like this for touch and keyboard.
- Turn transitions off under `prefers-reduced-motion`, as the dock does.

## Every state

Design these as well as the finished screen:

- **Loading:** saved details are `null` at first. Keep the space so the page doesn't jump.
- **Empty:** say what is missing and link to the fix, such as `/settings#profile`.
- **Working:** disable the button and say what is happening: "Preparing your photo…"
- **Done or failed:** show a short message near the action, with `role="status"`.

## Accessibility

- Text needs at least 4.5:1 contrast. Icons and control outlines need at least 3:1.
- Everything works with a keyboard. If something can be dragged, it can also be moved with the arrow keys.
- Keep the focus outline visible.
- Make buttons and links that stand alone at least 44 px high (`min-h-11`).
- Use real buttons, links, labels and headings in order.

## Wording

- Use short, plain sentences, and "you" and "your".
- Name buttons after what they do: "Save profile", not "Submit".
- Say what went wrong and what to try: "That file couldn't be opened as an image. Try a JPG, PNG or WebP."
- No emoji, exclamation marks or sales language.
- Never suggest that OpenDIU is an official university service.

PDFs that an app creates, such as cover pages, follow DIU's required format instead of this file.

## Before you open a pull request

- [ ] It works at 360 px wide and on a desktop
- [ ] It works using only the keyboard
- [ ] It uses the theme colours and shared classes, with no new colour or font
- [ ] Loading, empty and error states are handled
- [ ] The last item on the page isn't hidden by the Apps button

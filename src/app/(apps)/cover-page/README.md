# Cover page

Makes a cover for an assignment, report or project, adds the student's work behind it, and saves everything as one PDF.

**Status: working**, except for the project cover, which needs a real example to copy.

## First version

Covers:

- Assignment
- Lab report
- Final lab report
- Lab report index
- Project: not built yet

Adding the work:

- **Scan pages:** the camera view outlines the page as you point at it, and photos are cropped and straightened by themselves. Students can still drag the four corners. Then apply a clean black and white filter
- **Add a PDF:** attach an assignment that is already a PDF
- **Merge:** put the pages behind the cover and download one file, named like `<ID>_<CourseCode>_Assignment.pdf`

Scanning is part of the first version, not a later addition.

## How it should work

- Fill in name, student ID, department, batch and section with `useProfile()`. Don't ask for them again.
- Do everything in the browser. Photos and PDFs must never be uploaded.
- Course and teacher names will come from `data/academics/<dept>/`. That data doesn't exist yet, so let students type them.
- Test with many photos on an ordinary phone. Large images can use up its memory.

PDFs use `@cantoo/pdf-lib`, a maintained copy of `pdf-lib`. It is about 250 KB compressed, so `make-pdf.ts` loads it only when a student adds or downloads a PDF. Scanning uses Canvas and our own code, because `opencv.js` is about 3.7 MB compressed.

`find-page.ts` finds the page by looking for four straight edges with brighter paper inside them. It works best with white paper on a darker surface. When it isn't sure it leaves the photo whole, because a wrong crop hides work.

The black and white filter in `draw-page.ts` estimates how bright the blank paper is at each place and divides by it. A dark area wider than about 7% of the page looks like a shadow to it, so solid black drawings may lose their middle. Use "Original" for those.

The live camera needs `https` or `localhost`. Anywhere else, "Scan with camera" opens the phone's own camera app. The live view saves a video frame, which on some phones is less sharp than a photo from the camera app.

Added PDFs are drawn on the page with `pdfjs-dist`, because phones can't show a PDF inside a page. It is about 550 KB compressed, and loads only when there is a PDF to show. We don't ship its extra decoders, so a PDF with JPEG 2000 or JBIG2 images may look incomplete in the preview. The download is not affected.

Every page is saved in IndexedDB as soon as it is added, because a phone may close the browser tab while the camera is open. "Start over" deletes them.

## Where the layouts come from

The wording, order and measurements copy covers made with diucoverpage.com, a tool DIU students already use. They are not from an official university template. Those covers have no marking rubric, so ours don't either.

`cover-layout.ts` works out where everything goes. The preview and the PDF both draw its result, so they always match. If you change a layout, change it there.

Covers use the PDF's built-in Helvetica font, which has no Bangla letters. The page says so if someone types them.

## Still to decide

- Written permission to use the university's logo. It appears only on generated covers, never in the interface.
- The project cover, and any marking rubric, taken from real DIU examples
- Bangla on covers. It needs an embedded font and about 340 KB more code.

## Files

- `manifest.tsx`: name, icon, search words and plan
- `page.tsx`: the page at `/cover-page`
- `cover-page.tsx`: the sections of the page, and the download
- `work-list.tsx`: adds, reorders and removes scans and PDFs
- `scan-editor.tsx`: full-screen crop and filter controls
- `scan.ts`: shrinks a photo and asks for the finished page
- `scan-camera.tsx`: full-screen camera that outlines the page
- `find-page.ts`: finds the four corners of a page in a picture
- `find-worker.ts`: runs `find-page.ts` in the background
- `draw-page.ts`: straightens and filters a page
- `scan-worker.ts`: runs `draw-page.ts` in the background
- `work-store.ts`: saves the work in this browser
- `page-previews.tsx`: shows every scan and PDF page under the cover
- `make-pdf.ts`: joins everything into one PDF
- `covers.ts`: the cover types, their fields and wording
- `cover-form.tsx`: the form for a cover
- `cover-layout.ts`: where everything goes on a cover
- `cover-preview.tsx`: shows the cover on the page
- `text-widths.ts`: how wide each letter is, for splitting long lines
- `logos.ts`: the logo images, for covers only

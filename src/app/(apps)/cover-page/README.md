# Cover page

Makes a cover for an assignment, report or project, adds the student's work behind it, and saves everything as one PDF.

**Status: planned.** The page only shows a list of what's coming.

## First version

Covers:

- Theory assignment
- Lab report
- Final lab report
- Lab index
- Project

Adding the work:

- **Scan pages:** photograph handwritten pages, drag the four corners to crop and straighten them, and apply a clean black and white filter
- **Add a PDF:** attach an assignment that is already a PDF
- **Merge:** put the pages behind the cover and download one file, named like `<ID>_<CourseCode>_Assignment.pdf`

Scanning is part of the first version, not a later addition.

## How it should work

- Fill in name, student ID, department, batch and section with `useProfile()`. Don't ask for them again.
- Do everything in the browser. Photos and PDFs must never be uploaded.
- Course and teacher names will come from `data/academics/<dept>/`. That data doesn't exist yet, so let students type them.
- Test with many photos on an ordinary phone. Large images can use up its memory.

The [blueprint](../../../../docs/blueprint.md) suggests `pdf-lib` for PDFs, and Canvas or `opencv.js` for scanning. Neither library is installed. Compare their download sizes before adding one, and load them only when this app needs them.

## Still to decide

- The exact layout and marking rubric for each cover, taken from real DIU examples
- Whether the covers may use the university's logo

## Files

- `manifest.tsx`: name, icon, search words and plan
- `page.tsx`: the page at `/cover-page`

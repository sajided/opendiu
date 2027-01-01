import type { PDFDocument as Pdf } from "@cantoo/pdf-lib";
import { PAGE, type Shape } from "./cover-layout";
import { logos } from "./logos";
import type { WorkItem } from "./work-store";

/** The PDF package is large, so it is downloaded only when it is needed. */
const loadPackage = () => import("@cantoo/pdf-lib");

/** An error whose message can be shown to the student. */
export class PdfProblem extends Error {}

async function openPdf(file: Blob, name: string) {
  const { PDFDocument, EncryptedPDFError } = await loadPackage();
  const bytes = await file.arrayBuffer();
  try {
    const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
    if (pdf.getPageCount() === 0) throw new Error("No pages");
    return pdf;
  } catch (error) {
    if (error instanceof EncryptedPDFError) {
      throw new PdfProblem(`${name} is locked, so its pages can't be copied. Save an unlocked copy, then add that.`);
    }
    throw new PdfProblem(`${name} couldn't be opened as a PDF. It may be damaged. Try saving it again.`);
  }
}

/** Checks that a PDF can be used, and returns how many pages it has. */
export async function countPages(file: File) {
  return (await openPdf(file, file.name)).getPageCount();
}

/** An SVG path for a box with rounded corners. */
function boxPath(width: number, height: number, r: number) {
  return `M${r} 0H${width - r}A${r} ${r} 0 0 1 ${width} ${r}V${height - r}A${r} ${r} 0 0 1 ${width - r} ${height}H${r}A${r} ${r} 0 0 1 0 ${height - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`;
}

async function addCover(pdf: Pdf, shapes: Shape[]) {
  const { StandardFonts, rgb } = await loadPackage();
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const color = (hex: string) => {
    const [red, green, blue] = [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16) / 255);
    return rgb(red, green, blue);
  };
  const page = pdf.addPage([PAGE.width, PAGE.height]);
  // Our layout measures from the top of the page, and PDFs measure from the bottom.
  const up = (y: number) => PAGE.height - y;

  for (const shape of shapes) {
    if (shape.kind === "text") {
      page.drawText(shape.text, { x: shape.x, y: up(shape.y), size: shape.size, font: shape.bold ? bold : regular, color: color(shape.color) });
    } else if (shape.kind === "line") {
      page.drawLine({ start: { x: shape.x1, y: up(shape.y1) }, end: { x: shape.x2, y: up(shape.y2) }, thickness: shape.width, color: color(shape.color) });
    } else if (shape.kind === "box") {
      page.drawSvgPath(boxPath(shape.width, shape.height, shape.radius), {
        x: shape.x, y: up(shape.y), borderWidth: shape.line, borderColor: color(shape.color), color: shape.fill ? color(shape.fill) : undefined,
      });
    } else {
      const response = await fetch(logos[shape.logo].src);
      if (!response.ok) throw new Error("The logo couldn't be loaded.");
      const image = await pdf.embedJpg(await response.arrayBuffer());
      page.drawImage(image, { x: shape.x, y: up(shape.y + shape.height), width: shape.width, height: shape.height, opacity: shape.opacity });
    }
  }
}

/** Puts the cover first, if there is one, then every scan and PDF in order. */
export async function makePdf(items: WorkItem[], cover: Shape[]) {
  const { PDFDocument } = await loadPackage();
  const result = await PDFDocument.create();
  if (cover.length) await addCover(result, cover);
  for (const item of items) {
    if (item.kind === "pdf") {
      const source = await openPdf(item.file, item.name);
      const pages = await result.copyPages(source, source.getPageIndices());
      pages.forEach((page) => result.addPage(page));
    } else {
      const image = await result.embedJpg(await item.page.arrayBuffer());
      const wide = image.width > image.height;
      const page = result.addPage(wide ? [PAGE.height, PAGE.width] : [PAGE.width, PAGE.height]);
      const { width, height } = image.scaleToFit(page.getWidth(), page.getHeight());
      page.drawImage(image, { x: (page.getWidth() - width) / 2, y: (page.getHeight() - height) / 2, width, height });
    }
  }
  const bytes = await result.save();
  return new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" });
}

/** Joins the parts that aren't empty, such as "<ID>_<CourseCode>_Assignment.pdf", without characters that file names can't contain. */
export function fileName(...parts: string[]) {
  const safe = parts.map((part) => part.replace(/[^\p{L}\p{M}\p{N}_-]+/gu, "")).filter(Boolean);
  return `${safe.join("_")}.pdf`;
}

export function download(file: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  // Give slow phones time to start saving before the file is released.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

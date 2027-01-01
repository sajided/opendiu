import type { Profile } from "@/lib/profile";
import { coverFields, coverTypes, type Cover, type CoverField } from "./covers";
import { textWidth } from "./text-widths";

/** A4 in points, the unit PDFs use. There are 72 points in an inch. */
export const PAGE = { width: 595.28, height: 841.89 };

/** Something to draw. Distances are from the top left of the page. For text, `y` is the line it sits on. */
export type Shape =
  | { kind: "text"; x: number; y: number; text: string; size: number; bold: boolean; color: string }
  | { kind: "line"; x1: number; y1: number; x2: number; y2: number; width: number; color: string }
  | { kind: "box"; x: number; y: number; width: number; height: number; radius: number; line: number; color: string; fill?: string }
  | { kind: "logo"; logo: "header" | "monogram"; x: number; y: number; width: number; height: number; opacity: number };

// Measured from the example covers.
const BLACK = "#000000";
const NAVY = "#2b395c";
const GREY = "#808080";
const FRAME = { x: 29, y: 29, width: 537.3, height: 783.6 };
const TEXT = { left: 72.7, right: 540 };
const TABLE = { left: 37.5, right: 557.8, top: 204 };
const columns = [
  { name: "Exp. No", width: 73.5, center: true },
  { name: "Date", width: 105, center: true },
  { name: "Name of Experiment", width: 180, center: false },
  { name: "Page No", width: 79.8, center: true },
  { name: "Remarks", width: 82, center: true },
];

type Piece = { text: string; bold: boolean };

/** Splits text into lines that fit. A word too long for a whole line is cut. */
function wrap(pieces: Piece[], size: number, maxWidth: number) {
  const lines: Piece[][] = [[]];
  let used = 0;
  for (const { text, bold } of pieces) {
    for (let word of text.match(/\s+|\S+/g) ?? []) {
      let width = textWidth(word, size, bold);
      if (used + width > maxWidth && used > 0) {
        lines.push([]);
        used = 0;
        if (!word.trim()) continue;
      }
      while (width > maxWidth && word.length > 1) {
        let end = word.length - 1;
        while (end > 1 && textWidth(word.slice(0, end), size, bold) > maxWidth) end--;
        lines.at(-1)!.push({ text: word.slice(0, end), bold });
        lines.push([]);
        word = word.slice(end);
        width = textWidth(word, size, bold);
      }
      lines.at(-1)!.push({ text: word, bold });
      used += width;
    }
  }
  return lines;
}

/** Draws one line, joining neighbours in the same weight so that text can be copied from the PDF. */
function drawLine(line: Piece[], x: number, y: number, size: number, color = BLACK): Shape[] {
  const shapes: Shape[] = [];
  for (const { text, bold } of line) {
    const last = shapes.at(-1);
    if (last?.kind === "text" && last.bold === bold) last.text += text;
    else shapes.push({ kind: "text", x, y, text, size, bold, color });
    x += textWidth(text, size, bold);
  }
  return shapes;
}

/** A centred, underlined heading. */
function heading(text: string, y: number, size: number): Shape[] {
  const width = textWidth(text, size, true);
  const x = (PAGE.width - width) / 2;
  const under = y + size * 0.24;
  return [
    { kind: "text", x, y, text, size, bold: true, color: NAVY },
    { kind: "line", x1: x, y1: under, x2: x + width, y2: under, width: 1.5, color: NAVY },
  ];
}

/** "2027-01-31", as date inputs give it, becomes "31/01/2027". */
export function printDate(date: string) {
  return date.split("-").reverse().join("/");
}

const background: Shape[] = [
  { kind: "logo", logo: "monogram", x: 157.8, y: 283.7, width: 279.3, height: 273.4, opacity: 0.2 },
  { kind: "box", ...FRAME, radius: 0, line: 1.5, color: BLACK },
  { kind: "logo", logo: "header", x: 105, y: 56.2, width: 384.9, height: 105, opacity: 1 },
];

/** `scale` shrinks the text when long answers would run off the page. */
function drawCover(cover: Cover, profile: Profile, scale: number) {
  const size = 18 * scale;
  const step = 25.2 * scale;
  const shapes = heading(coverTypes[cover.type].title, 194.5, size);
  let y = 194.5 + 3.5 * scale;

  function write(label: string, value: string, boldValue = false) {
    for (const line of wrap([{ text: label, bold: true }, { text: ` ${value}`, bold: boldValue }], size, TEXT.right - TEXT.left)) {
      y += step;
      shapes.push(...drawLine(line, TEXT.left, y, size));
    }
  }
  const writeField = (field: CoverField) => write(`${coverFields[field].printed}:`, cover[field]);
  function section(title: string, gap: number) {
    y += gap * scale;
    shapes.push(...heading(title, y, size));
    y += 3.8 * scale;
  }

  coverTypes[cover.type].about.forEach(writeField);
  section("Submitted To", 55);
  writeField("teacherName");
  writeField("designation");
  write("Department of", cover.teacherDepartment, true);
  write("Daffodil International University", "");
  section("Submitted By", 39.3);
  write("Name:", profile.name);
  write("ID:", profile.studentId);
  write("Section:", [profile.batch, profile.section].filter(Boolean).join("_"));
  writeField("semester");
  write("Department of", profile.department, true);
  write("Daffodil International University", "");

  y += 44.4 * scale;
  const date = `${coverFields.date.printed}: ${printDate(cover.date)}`;
  // Leave room to write the date by hand.
  const width = textWidth(date, size, true) + (cover.date ? 0 : 90 * scale);
  const x = (PAGE.width - width) / 2;
  const box = { x: x - 8 * scale, y: y - 23 * scale, width: width + 16 * scale, height: 33 * scale };
  shapes.push(
    { kind: "box", ...box, radius: box.height / 2, line: 1.5, color: NAVY },
    { kind: "text", x, y, text: date, size, bold: true, color: NAVY },
  );
  return { shapes, bottom: box.y + box.height };
}

function drawIndex(cover: Cover, scale: number) {
  const size = 12 * scale;
  const lineHeight = 15 * scale;
  const shapes = heading(coverTypes.labIndex.title, 194.5, 18);
  const rows = [
    columns.map(({ name }) => name),
    ...cover.experiments.map(({ name, date, pages }, i) => [`${i + 1}`, printDate(date), name, pages, ""]),
  ];

  let y = TABLE.top;
  rows.forEach((row, i) => {
    const cells = row.map((text, c) => wrap([{ text, bold: i === 0 }], size, columns[c].width - 12));
    const height = Math.max(...cells.map((lines) => lines.length)) * lineHeight + 9.75 * scale;
    let x = TABLE.left;
    cells.forEach((lines, c) => {
      const { width, center } = columns[c];
      shapes.push({ kind: "box", x, y, width, height, radius: 0, line: 0.75, color: GREY, fill: i === 0 ? "#f5f7ff" : undefined });
      const top = y + (height - lines.length * lineHeight) / 2;
      lines.forEach((line, l) => {
        const lineWidth = line.reduce((total, piece) => total + textWidth(piece.text, size, piece.bold), 0);
        shapes.push(...drawLine(line, center ? x + (width - lineWidth) / 2 : x + 6, top + (l + 0.78) * lineHeight, size));
      });
      x += width;
    });
    y += height;
  });
  return { shapes, bottom: y };
}

/** Everything on the cover, in drawing order. The preview and the PDF both draw this, so they match. */
export function layOutCover(cover: Cover, profile: Profile): Shape[] {
  const limit = FRAME.y + FRAME.height - 12;
  let scale = 1;
  for (;;) {
    const { shapes, bottom } = cover.type === "labIndex" ? drawIndex(cover, scale) : drawCover(cover, profile, scale);
    if (bottom <= limit || scale < 0.4) return [...background, ...shapes];
    scale *= 0.95;
  }
}

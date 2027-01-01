"use client";

import type { PDFDocumentProxy } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import { PAGE } from "./cover-layout";
import type { AttachedPdf, ShownItem } from "./work-store";

const WIDTH = 900;
const A4 = PAGE.width / PAGE.height;

/** Every page of the student's work, in the order it will have in the PDF. */
export function PagePreviews({ items, firstPage }: { items: ShownItem[]; firstPage: number }) {
  const starts = items.map((_, i) => items.slice(0, i).reduce((page, item) => page + (item.kind === "pdf" ? item.pages : 1), firstPage));
  return items.map((item, i) =>
    item.kind === "pdf" ? <PdfPages key={item.id} pdf={item} firstPage={starts[i]} /> : <ScanPage key={item.id} url={item.url} number={starts[i]} />,
  );
}

function ScanPage({ url, number }: { url: string; number: number }) {
  const [wide, setWide] = useState(false);
  return (
    <Sheet number={number} ratio={wide ? 1 / A4 : A4}>
      {/* eslint-disable-next-line @next/next/no-img-element -- a local blob, nothing to optimise */}
      <img src={url} alt={`Page ${number}`} onLoad={({ currentTarget: image }) => setWide(image.naturalWidth > image.naturalHeight)} className="size-full object-contain" />
    </Sheet>
  );
}

/** Opens a PDF with PDF.js, which is large, so it is downloaded only when there is a PDF to show. */
async function openPdf(file: Blob) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  return pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
}

function PdfPages({ pdf, firstPage }: { pdf: AttachedPdf; firstPage: number }) {
  const [opened, setOpened] = useState<PDFDocumentProxy | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let stopped = false;
    const opening = openPdf(pdf.file);
    opening.then((task) => task.promise).then(
      (result) => { if (!stopped) setOpened(result); },
      () => { if (!stopped) setFailed(true); },
    );
    return () => {
      stopped = true;
      opening.then((task) => task.destroy()).catch(() => {});
    };
  }, [pdf.file]);

  if (failed) return <p className="break-words">{pdf.name} can&apos;t be shown here, but it will be in your download.</p>;
  return Array.from({ length: pdf.pages }, (_, i) => <PdfPage key={i} pdf={opened} index={i + 1} number={firstPage + i} />);
}

/** Draws one page when it is about to scroll into view, so that a long PDF doesn't fill the phone's memory. */
function PdfPage({ pdf, index, number }: { pdf: PDFDocumentProxy | null; index: number; number: number }) {
  const sheet = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [drawn, setDrawn] = useState<{ url: string; ratio: number } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const watcher = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { rootMargin: "800px" });
    if (sheet.current) watcher.observe(sheet.current);
    return () => watcher.disconnect();
  }, []);

  const waiting = near && !drawn && !failed;
  useEffect(() => {
    if (!pdf || !waiting) return;
    let stopped = false;
    async function draw(source: PDFDocumentProxy) {
      const page = await source.getPage(index);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: WIDTH / size.width });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      await page.render({ canvas, viewport }).promise;
      // A JPEG takes far less memory than the canvas it came from.
      const picture = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
      canvas.width = 0;
      page.cleanup();
      if (!picture) throw new Error("The page couldn't be drawn.");
      if (!stopped) setDrawn({ url: URL.createObjectURL(picture), ratio: size.width / size.height });
    }
    draw(pdf).catch(() => { if (!stopped) setFailed(true); });
    return () => { stopped = true; };
  }, [pdf, waiting, index]);

  const url = drawn?.url;
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  return (
    <div ref={sheet}>
      <Sheet number={number} ratio={drawn?.ratio ?? A4}>
        {drawn ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local blob, nothing to optimise
          <img src={drawn.url} alt={`Page ${number}`} className="size-full" />
        ) : (
          <p className="grid size-full place-items-center p-5 text-center text-muted">{failed ? "This page can't be shown here, but it will be in your download." : "Loading…"}</p>
        )}
      </Sheet>
    </div>
  );
}

function Sheet({ number, ratio, children }: { number: number; ratio: number; children: React.ReactNode }) {
  return (
    <figure>
      <div className="w-full bg-white" style={{ aspectRatio: ratio }}>{children}</div>
      <figcaption className="mt-1.5 text-sm text-muted">Page {number}</figcaption>
    </figure>
  );
}

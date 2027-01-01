"use client";

import { useRef, useState, type ChangeEvent, type DragEvent, type MouseEvent } from "react";
import { countPages, PdfProblem } from "./make-pdf";
import { makePage, shrinkPhoto, wholePhoto, type ScanSettings } from "./scan";
import { ScanCamera } from "./scan-camera";
import { ScanEditor } from "./scan-editor";
import { moveItem, newId, putItem, removeItem, type Scan, type ShownItem } from "./work-store";

const plain = "min-h-11 rounded-md bg-white/60 px-5 font-medium hover:bg-white disabled:opacity-50";
const small = "min-h-11 rounded-md bg-white/60 px-3 hover:bg-white aria-disabled:opacity-50 aria-disabled:hover:bg-white/60";
const notSaved = "Your browser couldn't save this on your device, so it will be lost if you reload. Download the PDF before you leave.";

const countOf = (item: ShownItem) => (item.kind === "pdf" ? item.pages : 1);
const isPdf = (file: File) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

/** Adds, adjusts, reorders and removes the pages that go in the PDF. */
export function WorkList({ items, firstPage, ready, busy, setBusy }: {
  items: ShownItem[];
  /** The page number of the first item. It is 2 when there is a cover. */
  firstPage: number;
  ready: boolean;
  busy: boolean;
  setBusy: (busy: boolean) => void;
}) {
  const camera = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [editing, setEditing] = useState<Scan | null>(null);
  /** True while cropping a photo that was only just taken, so that Cancel throws it away. */
  const [isNew, setIsNew] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [message, setMessage] = useState("");
  const [dropping, setDropping] = useState(false);

  async function addPhoto(file: File, openEditor: boolean) {
    let scan: Scan;
    let cropped = false;
    try {
      const { corners, ...shrunk } = await shrinkPhoto(file);
      cropped = corners !== null;
      const settings: ScanSettings = { corners: corners ?? wholePhoto, filter: "clean", turns: 0 };
      scan = { id: newId(), kind: "scan", ...shrunk, ...settings, page: await makePage(shrunk.photo, settings) };
    } catch {
      throw new PdfProblem(`${file.name} couldn't be opened. Try a JPG, PNG, WebP or PDF.`);
    }
    // Save before cropping, because a phone may close the tab at any time.
    const saved = await putItem(scan);
    if (openEditor) {
      setIsNew(true);
      setEditing(scan);
    }
    return { saved, cropped };
  }

  async function addFromCamera(photo: File) {
    setBusy(true);
    try {
      const { saved, cropped } = await addPhoto(photo, false);
      return [cropped ? "Page added and cropped." : "Page added. Its edges weren't clear, so crop it in the list after.", !saved && notSaved].filter(Boolean).join(" ");
    } catch {
      return "The page couldn't be added. Your phone may be low on memory. Close other tabs and try again.";
    } finally {
      setBusy(false);
    }
  }

  function openCamera() {
    setMessage("");
    // Browsers allow a live camera only on a secure (https) page. Without it, use the phone's camera app.
    if (navigator.mediaDevices) setScanning(true);
    else camera.current?.click();
  }

  async function addPdf(file: File) {
    const pages = await countPages(file);
    return { saved: await putItem({ id: newId(), kind: "pdf", file, name: file.name, pages }), cropped: false };
  }

  async function addFiles(files: File[], openEditor = false) {
    if (!files.length || busy || !ready) return;
    setBusy(true);
    const problems: string[] = [];
    let saved = true;
    let cropped = 0;
    // One at a time: several full-size photos at once can use up a phone's memory.
    for (const [index, file] of files.entries()) {
      setMessage(files.length === 1 ? "Preparing your file…" : `Preparing ${index + 1} of ${files.length}…`);
      try {
        const result = await (isPdf(file) ? addPdf(file) : addPhoto(file, openEditor));
        saved = result.saved && saved;
        if (result.cropped) cropped++;
      } catch (error) {
        problems.push(error instanceof PdfProblem ? error.message : "The PDF tool couldn't load. Check your connection and try again.");
      }
    }
    const added = files.length - problems.length;
    setMessage([
      added > 0 && (added === 1 ? "Added." : `${added} files added.`),
      cropped > 0 && "Photos were cropped to the page where its edges were clear. Press Crop to change one.",
      ...problems,
      !saved && notSaved,
    ].filter(Boolean).join(" "));
    setBusy(false);
  }

  function onPick(event: ChangeEvent<HTMLInputElement>, openEditor: boolean) {
    const files = [...(event.target.files ?? [])];
    event.target.value = "";
    addFiles(files, openEditor);
  }

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDropping(false);
    addFiles([...event.dataTransfer.files]);
  }

  function closeEditor() {
    setEditing(null);
    setIsNew(false);
  }

  async function cancelEditing(scan: Scan) {
    closeEditor();
    if (!isNew) return;
    setMessage((await removeItem(scan.id)) ? "Photo not added." : "Removed from the list, but your browser couldn't delete its saved copy.");
  }

  async function change(scan: Scan, settings: Partial<ScanSettings>) {
    if (busy) return;
    setBusy(true);
    setMessage("Preparing the page…");
    try {
      // Build a plain record, so the temporary picture address isn't saved with it.
      const { id, kind, photo, width, height, corners, filter, turns } = { ...scan, ...settings };
      const page = await makePage(photo, { corners, filter, turns });
      const saved = await putItem({ id, kind, photo, width, height, corners, filter, turns, page });
      setMessage(saved ? "Page updated." : notSaved);
    } catch {
      setMessage("That page couldn't be changed. Your phone may be low on memory. Close other tabs and try again.");
    }
    setBusy(false);
  }

  async function move(event: MouseEvent<HTMLButtonElement>, item: ShownItem, index: number, by: -1 | 1) {
    const button = event.currentTarget;
    if (busy || !items[index + by]) return;
    const saving = moveItem(item.id, by);
    // Moving the row can drop the keyboard focus, so put it back.
    requestAnimationFrame(() => button.focus());
    setMessage((await saving) ? by < 0 ? "Moved up." : "Moved down." : "Moved, but your browser couldn't save the new order.");
  }

  async function remove(item: ShownItem) {
    if (busy) return;
    const saving = removeItem(item.id);
    heading.current?.focus();
    setMessage((await saving) ? "Removed." : "Removed from the list, but your browser couldn't delete its saved copy.");
  }

  // Number the rows by the pages they become in the PDF.
  const starts = items.map((_, i) => items.slice(0, i).reduce((page, item) => page + countOf(item), firstPage));

  return (
    <section>
      <h2 ref={heading} tabIndex={-1} className="text-xl font-medium outline-none">2. Add your work</h2>
      <p className="mt-1">Photos of handwritten pages, or a PDF you already have.</p>

      <input ref={camera} type="file" accept="image/*" capture="environment" aria-label="Take a photo" onChange={(event) => onPick(event, true)} className="hidden" />
      <input ref={picker} type="file" accept="image/*,application/pdf,.pdf" multiple aria-label="Photos or PDFs" onChange={(event) => onPick(event, false)} className="hidden" />
      <div
        onDragOver={(event) => { event.preventDefault(); setDropping(true); }}
        onDragLeave={() => setDropping(false)}
        onDrop={onDrop}
        className={`mt-4 flex flex-wrap items-center gap-3 rounded-xl border-2 border-dashed border-[#7a7773] p-4 sm:p-5 ${dropping ? "bg-white/60" : ""}`}
      >
        <button type="button" disabled={!ready || busy} onClick={openCamera} className="btn disabled:opacity-50">Scan with camera</button>
        <button type="button" disabled={!ready || busy} onClick={() => picker.current?.click()} className={plain}>Add photos or PDFs</button>
        <p className="text-muted pointer-coarse:hidden">or drop them here</p>
      </div>
      <p role="status" className="mt-3 min-h-6">{ready ? message : "Loading your saved pages…"}</p>

      {items.length > 0 && (
        // Buttons in the list use aria-disabled, because a disabled button would lose the keyboard focus.
        <ol className="mt-3 divide-y divide-line border-y border-line">
          {items.map((item, index) => {
            const first = starts[index];
            const last = first + countOf(item) - 1;
            const name = first === last ? `page ${first}` : `pages ${first} to ${last}`;
            return (
              <li key={item.id} className="flex gap-4 py-4">
                {item.kind === "scan" ? (
                  <button type="button" aria-disabled={busy} aria-label={`Open ${name} to crop it`} onClick={() => !busy && setEditing(item)} className="h-28 w-20 shrink-0 self-start overflow-hidden rounded-md bg-white/60">
                    {/* eslint-disable-next-line @next/next/no-img-element -- a local blob, nothing to optimise */}
                    <img src={item.url} alt="" className="size-full object-contain" />
                  </button>
                ) : (
                  <div aria-hidden className="grid h-28 w-20 shrink-0 place-items-center rounded-md bg-white/60 font-medium">PDF</div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-medium first-letter:uppercase">{name}</p>
                  {item.kind === "pdf" && <p className="text-sm break-words text-muted">{item.name}</p>}
                  <div className="mt-2 flex flex-wrap gap-2">
                    {item.kind === "scan" && (
                      <>
                        <button type="button" aria-disabled={busy} aria-label={`Crop ${name}`} onClick={() => !busy && setEditing(item)} className={small}>Crop</button>
                        <button type="button" aria-disabled={busy} aria-label={`Turn ${name}`} onClick={() => change(item, { turns: (item.turns + 1) % 4 })} className={small}>Turn</button>
                      </>
                    )}
                    <button type="button" aria-disabled={busy} aria-label={`Remove ${name}`} onClick={() => remove(item)} className={small}>Remove</button>
                  </div>
                </div>
                {items.length > 1 && (
                  <div className="flex shrink-0 flex-col gap-2">
                    <button type="button" aria-disabled={busy || index === 0} aria-label={`Move ${name} up`} onClick={(event) => move(event, item, index, -1)} className={`${small} w-11`}><Arrow /></button>
                    <button type="button" aria-disabled={busy || index === items.length - 1} aria-label={`Move ${name} down`} onClick={(event) => move(event, item, index, 1)} className={`${small} w-11`}><Arrow down /></button>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {scanning && (
        <ScanCamera
          onPhoto={addFromCamera}
          onFallback={() => { setScanning(false); camera.current?.click(); }}
          onClose={() => setScanning(false)}
        />
      )}

      {editing && (
        <ScanEditor
          scan={editing}
          onCancel={() => cancelEditing(editing)}
          onSave={(corners, filter) => { closeEditor(); change(editing, { corners, filter }); }}
        />
      )}
    </section>
  );
}

function Arrow({ down = false }: { down?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden className={`size-5 ${down ? "rotate-180" : ""}`} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M10 16V4M5 9l5-5 5 5" />
    </svg>
  );
}

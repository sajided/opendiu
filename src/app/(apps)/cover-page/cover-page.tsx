"use client";

import { useMemo, useState } from "react";
import { useProfile } from "@/lib/profile";
import { createStored } from "@/lib/storage";
import { CoverForm } from "./cover-form";
import { layOutCover } from "./cover-layout";
import { CoverPreview } from "./cover-preview";
import { blankCover, coverTypes, fieldsFor, parseCover, printedValues, type Cover } from "./covers";
import { download, fileName, makePdf, PdfProblem } from "./make-pdf";
import { PagePreviews } from "./page-previews";
import { canPrint } from "./text-widths";
import { WorkList } from "./work-list";
import { removeAll, useWork } from "./work-store";

const quiet = "min-h-11 rounded-md px-5 font-medium hover:bg-ground disabled:opacity-50";
const nobody = { name: "", studentId: "", department: "", batch: "", section: "" };
const savedCover = createStored("opendiu:cover-page");

export function CoverPage() {
  const profile = useProfile();
  const raw = savedCover.useValue();
  const { loaded, items } = useWork();
  // Holds what was typed if the browser refuses to save it.
  const [unsaved, setUnsaved] = useState<Cover | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState("");

  const cover = useMemo(() => unsaved ?? parseCover(raw ?? ""), [unsaved, raw]);
  const shapes = useMemo(() => layOutCover(cover, profile ?? nobody), [cover, profile]);
  const values = profile && cover.include ? printedValues(cover, profile) : [];
  const empty = values.filter(({ value }) => !value.trim()).map(({ label }) => label);
  const unprintable = values.filter(({ value }) => !canPrint(value)).map(({ label }) => label);

  const pages = items.reduce((total, item) => total + (item.kind === "pdf" ? item.pages : 1), cover.include ? 1 : 0);
  const ready = loaded && profile !== null;
  const canDownload = ready && !busy && pages > 0 && !unprintable.length;
  const nothingToDelete = !items.length && !raw && !unsaved;

  function changeCover(change: Partial<Cover>) {
    const next = { ...cover, ...change };
    setUnsaved(savedCover.save(JSON.stringify(next)) ? null : next);
    setMessage("");
  }

  function pdfName() {
    const id = profile?.studentId ?? "";
    if (!cover.include) return fileName(id, "Scan");
    const course = fieldsFor(cover.type).includes("courseCode") ? cover.courseCode : "";
    return fileName(id, course, coverTypes[cover.type].file);
  }

  async function save() {
    setBusy(true);
    setMessage("Making your PDF…");
    try {
      const name = pdfName();
      download(await makePdf(items, cover.include ? shapes : []), name);
      setMessage(`${name} is ready. Check your downloads.`);
    } catch (error) {
      setMessage(error instanceof PdfProblem ? error.message : "The PDF couldn't be made. Check your connection, close other tabs and try again.");
    }
    setBusy(false);
  }

  async function startOver() {
    setConfirming(false);
    const coverCleared = savedCover.save("");
    setUnsaved(coverCleared ? null : blankCover);
    const pagesCleared = await removeAll();
    setMessage(coverCleared && pagesCleared ? "Your cover details and pages were deleted from this device." : "Your browser couldn't delete everything. Clear this site's data in your browser settings.");
  }

  const work = pages - (cover.include ? 1 : 0);
  const workText = `${work} ${work === 1 ? "page" : "pages"} of work`;
  const contents = [cover.include && "Cover", work > 0 && workText].filter(Boolean).join(", then ");

  // Shown beside the buttons, so it is seen from anywhere on the page.
  const notice = unprintable.length ? `Covers can only print English letters for now. Change this first: ${unprintable.join(", ")}.` : message;

  return (
    <div className="lg:grid lg:grid-cols-[3fr_2fr] lg:gap-12">
      {/* On a phone this wrapper has no box of its own, so the buttons stay fixed over the preview too. */}
      <div className="min-w-0 space-y-14 max-lg:contents">
        <section>
          <h2 className="mb-4 text-xl font-medium">1. Choose a cover</h2>
          <CoverForm cover={cover} profile={profile} onChange={changeCover} />
          {unsaved && <p role="status" className="mt-4">Your browser couldn&apos;t save these details, so they will be lost if you reload.</p>}
        </section>

        <WorkList items={items} firstPage={cover.include ? 2 : 1} ready={loaded} busy={busy} setBusy={setBusy} />

        <section>
          <h2 className="text-xl font-medium">3. Download</h2>
          <p className="mt-1">{contents || "Choose a cover or add a page to start."}</p>
          {empty.length > 0 && empty.length < values.length && cover.type !== "labIndex" && (
            <details>
              <summary className="flex min-h-11 w-fit cursor-pointer items-center underline underline-offset-4">{empty.length} {empty.length === 1 ? "detail is" : "details are"} still empty</summary>
              <p>{empty.join(", ")}. You can also write these by hand.</p>
            </details>
          )}
          <p className="mt-1 text-sm text-muted">Nothing is uploaded. On a shared computer, start over when you finish.</p>
        </section>

        {/* Fixed on the screen: above the Apps button until you reach step 3, then at the top while you look through the pages. */}
        <div className="sticky top-4 bottom-12 z-1 -mt-9! w-fit max-w-full rounded-xl bg-white p-2 shadow-lg">
          <p role="status" className={notice ? "max-w-md px-2 pt-1 pb-2" : ""}>{notice}</p>
          <div className="flex flex-wrap gap-2">
            {confirming ? (
              <>
                <button type="button" autoFocus onClick={() => setConfirming(false)} className={quiet}>Keep my work</button>
                <button type="button" disabled={busy} onClick={startOver} className="btn disabled:opacity-50">Delete everything</button>
              </>
            ) : (
              <>
                <button type="button" disabled={!canDownload} onClick={save} className="btn disabled:opacity-50">Download PDF</button>
                <button type="button" disabled={busy || nothingToDelete} onClick={() => setConfirming(true)} className={quiet}>Start over</button>
              </>
            )}
          </div>
        </div>
      </div>

      <section className={`min-w-0 max-lg:mt-14 ${items.length ? "" : "lg:sticky lg:top-6 lg:self-start"}`}>
        <h2 className="mb-4 text-xl font-medium">Preview</h2>
        <div className="max-w-md space-y-5">
          {cover.include && (
            <figure>
              <CoverPreview shapes={shapes} label={`Preview of the ${coverTypes[cover.type].name.toLowerCase()} cover`} />
              <figcaption className="mt-1.5 text-sm text-muted">Page 1, cover</figcaption>
            </figure>
          )}
          <PagePreviews items={items} firstPage={cover.include ? 2 : 1} />
          {!pages && <p className="text-muted">Your pages will show here.</p>}
        </div>
      </section>
    </div>
  );
}

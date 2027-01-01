"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { canStraighten, makePage, wholePhoto, type Corners, type Filter, type Point } from "./scan";
import type { Scan } from "./work-store";

const cornerNames = ["Top left", "Top right", "Bottom right", "Bottom left"];
const filters: { id: Filter; name: string }[] = [
  { id: "clean", name: "Black and white" },
  { id: "original", name: "Original" },
];
const plain = "min-h-11 rounded-md px-3 hover:bg-ground";
const limit = (value: number) => Math.min(1, Math.max(0, value));

/** Full-screen controls for cropping a photo and choosing its filter. */
export function ScanEditor({ scan, onCancel, onSave }: {
  scan: Scan;
  onCancel: () => void;
  onSave: (corners: Corners, filter: Filter) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const picture = useRef<HTMLImageElement>(null);
  const grab = useRef<{ x: number; y: number; from: Point } | null>(null);
  const [corners, setCorners] = useState(scan.corners);
  const [filter, setFilter] = useState(scan.filter);
  /** The whole photo in black and white. It is shown inside the corners, so moving them needs no new work. */
  const [clean, setClean] = useState<string | "failed" | null>(null);

  // Closes before the dialog leaves the page, so the browser can return the focus to the button that opened it.
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    const url = URL.createObjectURL(scan.photo);
    if (picture.current) picture.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [scan.photo]);

  useEffect(() => {
    let url = "";
    let stopped = false;
    makePage(scan.photo, { corners: wholePhoto, filter: "clean", turns: 0 }).then(
      (page) => {
        if (stopped) return;
        url = URL.createObjectURL(page);
        setClean(url);
      },
      () => { if (!stopped) setClean("failed"); },
    );
    return () => {
      stopped = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [scan.photo]);

  /** Ignores a move that would cross the sides over. */
  function moveCorner(index: number, to: Point) {
    const next = corners.map((corner, i) => (i === index ? { x: limit(to.x), y: limit(to.y) } : corner)) as Corners;
    if (canStraighten(next)) setCorners(next);
  }

  function onPointerDown(event: PointerEvent<HTMLButtonElement>, index: number) {
    if (event.button !== 0) return;
    grab.current = { x: event.clientX, y: event.clientY, from: corners[index] };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent, index: number) {
    const box = picture.current?.getBoundingClientRect();
    if (!grab.current || !box) return;
    const { x, y, from } = grab.current;
    moveCorner(index, { x: from.x + (event.clientX - x) / box.width, y: from.y + (event.clientY - y) / box.height });
  }

  function release() {
    grab.current = null;
  }

  function onKeyDown(event: KeyboardEvent, index: number) {
    const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!direction) return;
    event.preventDefault();
    const step = event.shiftKey ? 0.002 : 0.01;
    moveCorner(index, { x: corners[index].x + direction[0] * step, y: corners[index].y + direction[1] * step });
  }

  const showClean = filter === "clean" && clean !== null && clean !== "failed";
  const outline = corners.map(({ x, y }) => `${x * 100},${y * 100}`).join(" ");

  return (
    <dialog
      ref={dialog}
      aria-label="Adjust page"
      onCancel={(event) => { event.preventDefault(); onCancel(); }}
      className="fixed inset-0 m-0 size-full max-h-none max-w-none overflow-y-auto bg-ground text-ink"
    >
      <div className="flex min-h-full flex-col">
        <div className="sticky top-0 z-10 p-3">
          <div className="mx-auto flex max-w-2xl flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-white p-2 pl-4 shadow-lg">
            <fieldset className="mr-auto flex flex-wrap gap-x-4">
              <legend className="sr-only">Filter</legend>
              {filters.map(({ id, name }) => (
                <label key={id} className="flex min-h-11 items-center gap-2">
                  <input type="radio" name="filter" checked={filter === id} onChange={() => setFilter(id)} className="size-5 accent-ink" />
                  {name}
                </label>
              ))}
            </fieldset>
            <div className="flex gap-1">
              <button type="button" onClick={() => setCorners(wholePhoto)} className={plain}>Reset</button>
              <button type="button" onClick={onCancel} className={plain}>Cancel</button>
              <button type="button" onClick={() => onSave(corners, filter)} className="btn">Save</button>
            </div>
          </div>
        </div>
        <p className="px-5 text-center">Drag any corner that isn&apos;t on the edge of the page.</p>
        <p role="status" className="min-h-6 px-5 text-center text-muted">
          {filter === "clean" && clean === null && "Preparing the preview…"}
          {filter === "clean" && clean === "failed" && "The preview couldn't be shown. You can still save."}
        </p>
        <div className="grid flex-1 place-items-center px-8 pt-8 pb-12">
          <div className="relative" style={{ aspectRatio: `${scan.width} / ${scan.height}`, width: `min(100%, calc((100dvh - 15rem) * ${scan.width / scan.height}))` }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a local blob, nothing to optimise */}
            <img ref={picture} alt="Your photo" draggable={false} className="size-full select-none" />
            {showClean && (
              // eslint-disable-next-line @next/next/no-img-element -- a local blob, nothing to optimise
              <img src={clean} alt="" draggable={false} style={{ clipPath: `polygon(${corners.map(({ x, y }) => `${x * 100}% ${y * 100}%`).join(", ")})` }} className="pointer-events-none absolute inset-0 size-full select-none" />
            )}
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible" fill="none">
              <path d={`M0 0H100V100H0Z M${outline.replaceAll(" ", " L")}Z`} fill="#131313" fillRule="evenodd" opacity=".45" />
              <polygon points={outline} stroke="#131313" strokeWidth="4" vectorEffect="non-scaling-stroke" />
              <polygon points={outline} stroke="#fff" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
            {corners.map((corner, index) => (
              <button
                key={cornerNames[index]}
                type="button"
                aria-label={`${cornerNames[index]} corner. Drag it, or use the arrow keys, to move it.`}
                onPointerDown={(event) => onPointerDown(event, index)}
                onPointerMove={(event) => onPointerMove(event, index)}
                onPointerUp={release}
                onPointerCancel={release}
                onKeyDown={(event) => onKeyDown(event, index)}
                style={{ left: `${corner.x * 100}%`, top: `${corner.y * 100}%` }}
                className="absolute grid size-12 -translate-1/2 touch-none place-items-center rounded-full"
              >
                <span className="size-6 rounded-full border-3 border-ink bg-white/70 outline-2 outline-white" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </dialog>
  );
}

"use client";

import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import type { Frame } from "./wallpaper";

/** Full-screen controls for moving and zooming the wallpaper. */
export function FrameEditor({ frame, minZoom, onChange, onDrag, onReset, onFinish }: {
  frame: Frame;
  minZoom: number;
  onChange: (frame: Frame) => void;
  /** Move by a distance in pixels from where the drag began. */
  onDrag: (from: Frame, dx: number, dy: number) => void;
  onReset: () => void;
  onFinish: (save: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const grab = useRef<{ x: number; y: number; from: Frame } | null>(null);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    grab.current = { x: event.clientX, y: event.clientY, from: frame };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent) {
    if (grab.current) onDrag(grab.current.from, event.clientX - grab.current.x, event.clientY - grab.current.y);
  }

  function release() {
    grab.current = null;
  }

  function onKeyDown(event: KeyboardEvent) {
    const step = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[event.key];
    if (!step) return;
    event.preventDefault();
    onDrag(frame, step[0], step[1]);
  }

  const plain = "min-h-11 rounded-md px-3 hover:bg-ground";
  return (
    <dialog
      ref={dialog}
      aria-label="Move and zoom wallpaper"
      onCancel={(event) => { event.preventDefault(); onFinish(false); }}
      className="fixed inset-0 m-0 size-full max-h-none max-w-none bg-transparent text-ink text-shadow-none backdrop:bg-transparent"
    >
      <div
        role="group"
        tabIndex={0}
        aria-label="Wallpaper. Drag it, or use the arrow keys, to move it."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
        onWheel={(event) => !grab.current && onChange({ ...frame, zoom: frame.zoom * Math.exp(-event.deltaY * 0.002) })}
        onKeyDown={onKeyDown}
        className="absolute inset-0 cursor-grab touch-none focus-visible:-outline-offset-4 active:cursor-grabbing"
      />
      <div className="absolute inset-x-3 top-3 mx-auto flex max-w-2xl flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-white p-2 pl-4 shadow-lg">
        <p className="mr-auto font-medium">Drag to move</p>
        <label className="flex min-h-11 items-center gap-3 pr-2">
          Zoom
          <input
            id="wallpaper-zoom"
            type="range"
            min={minZoom}
            max="3"
            step="0.01"
            value={frame.zoom}
            onChange={(event) => onChange({ ...frame, zoom: event.target.valueAsNumber })}
            className="w-32 accent-ink sm:w-40"
          />
        </label>
        <div className="flex gap-1">
          <button type="button" onClick={onReset} className={plain}>Reset</button>
          <button type="button" onClick={() => onFinish(false)} className={plain}>Cancel</button>
          <button type="button" onClick={() => onFinish(true)} className="btn">Save</button>
        </div>
      </div>
    </dialog>
  );
}

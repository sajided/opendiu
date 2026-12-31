"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { createStored } from "@/lib/storage";

/** 0 is the left or top edge of the area, 1 the right or bottom. The box always stays inside. */
type Position = { x: number; y: number };

const start: Position = { x: 0.5, y: 0.1 };
/** Clear it to put the greeting back. */
export const greetingPosition = createStored("opendiu:greeting-position");
const stored = greetingPosition;
const limit = (value: number) => Math.max(0, Math.min(1, value));

function parse(raw: string | null): Position {
  try {
    const { x, y } = JSON.parse(raw || "null");
    if (Number.isFinite(x) && Number.isFinite(y)) return { x: limit(x), y: limit(y) };
  } catch {}
  return start;
}

/** Lets people drag its contents around the parent, or move them with the arrow keys. */
export function Movable({ label, children }: { label: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const grab = useRef<{ x: number; y: number; from: Position } | null>(null);
  const raw = stored.useValue();
  const [dragged, setDragged] = useState<Position | null>(null);
  const position = dragged ?? parse(raw);
  const moved = position.x !== start.x || position.y !== start.y;

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || (event.target as Element).closest("a, button")) return;
    grab.current = { x: event.clientX, y: event.clientY, from: position };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragged(position);
  }

  function onPointerMove(event: PointerEvent) {
    const area = box.current?.parentElement;
    if (!grab.current || !box.current || !area) return;
    const { x, y, from } = grab.current;
    const roomX = Math.max(1, area.clientWidth - box.current.offsetWidth);
    const roomY = Math.max(1, area.clientHeight - box.current.offsetHeight);
    const nextX = limit(from.x + (event.clientX - x) / roomX);
    setDragged({
      x: Math.abs(nextX - 0.5) * roomX < 12 ? 0.5 : nextX,
      y: limit(from.y + (event.clientY - y) / roomY),
    });
  }

  function onPointerEnd() {
    if (grab.current && dragged) stored.save(JSON.stringify(dragged));
    grab.current = null;
    setDragged(null);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.target !== event.currentTarget) return;
    const step = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[event.key];
    if (!step) return;
    event.preventDefault();
    const round = (value: number) => Math.round(limit(value) * 1000) / 1000;
    stored.save(JSON.stringify({ x: round(position.x + step[0]), y: round(position.y + step[1]) }));
  }

  return (
    <>
      {dragged?.x === 0.5 && <span aria-hidden className="absolute inset-y-0 left-1/2 border-l border-dashed border-current/40" />}
      <div
        ref={box}
        role="group"
        tabIndex={0}
        aria-label={`${label}. Drag it, or use the arrow keys, to move it.`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onKeyDown={onKeyDown}
        style={{
          left: `${position.x * 100}%`,
          top: `${position.y * 100}%`,
          transform: `translate(${position.x * -100}%, ${position.y * -100}%)`,
          visibility: raw === null ? "hidden" : undefined,
        }}
        className={`group absolute w-max max-w-full cursor-grab touch-none rounded-xl border border-dashed p-4 select-none hover:border-current/40 ${dragged ? "cursor-grabbing border-current/40" : "border-transparent"}`}
      >
        {children}
        {moved && !dragged && (
          <button
            type="button"
            onClick={() => stored.save("")}
            className="absolute top-full left-1/2 min-h-11 -translate-x-1/2 rounded-md bg-white px-3 text-sm text-ink text-shadow-none whitespace-nowrap opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
          >
            Reset position
          </button>
        )}
      </div>
    </>
  );
}

"use client";

import { useState, type ReactNode } from "react";
import { setReframing, useReframing } from "@/lib/reframing";
import { createStored } from "@/lib/storage";
import { photoFrame, useWallpaper, type Photo } from "@/lib/wallpaper";
import { FrameEditor } from "./frame-editor";

export type Frame = { x: number; y: number; zoom: number };

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const campusFrame = createStored("opendiu:wallpaper-frame");

function parse(raw: string | null): Frame | null {
  try {
    const { x, y, zoom } = JSON.parse(raw || "null");
    if ([x, y, zoom].every(Number.isFinite)) return { x, y, zoom };
  } catch {}
  return null;
}

export function Wallpaper({ campus }: { campus: ReactNode }) {
  const { ready, photo } = useWallpaper();
  if (!ready) return null;
  return photo ? <PhotoWallpaper key={photo.url} photo={photo} /> : <CampusWallpaper>{campus}</CampusWallpaper>;
}

/** The frame being shown, plus what the editor needs. An empty saved value means the default. */
function useFrame(store: ReturnType<typeof createStored>, limit: (frame: Frame) => Frame) {
  const saved = parse(store.useValue());
  const reframing = useReframing();
  const [draft, setDraft] = useState<Frame | "default" | null>(null);
  const current = reframing && draft ? draft : saved;

  return {
    reframing,
    frame: current && current !== "default" ? limit(current) : null,
    change: (next: Frame) => setDraft(limit(next)),
    reset: () => setDraft("default"),
    finish(save: boolean) {
      if (save && draft) store.save(draft === "default" ? "" : JSON.stringify(draft));
      setDraft(null);
      setReframing(false);
    },
  };
}

const layer = "pointer-events-none fixed inset-0 -z-10 overflow-hidden";

/*
 * Campus drawing. x and y are offsets as fractions of the window.
 * The default is written twice: as classes, so CSS can pick by screen size, and as numbers for the editor.
 */
const campusDefault = "translate-x-[-3vw] translate-y-[-7dvh] scale-[1.05] sm:translate-x-0 sm:translate-y-[-4dvh] lg:translate-x-[-25.52vw] lg:translate-y-[63.39dvh] lg:scale-[2.16]";
function campusDefaultFrame(): Frame {
  if (window.matchMedia("(min-width: 64rem)").matches) return { x: -0.2552, y: 0.6339, zoom: 2.16 };
  if (window.matchMedia("(min-width: 40rem)").matches) return { x: 0, y: -0.04, zoom: 1.05 };
  return { x: -0.03, y: -0.07, zoom: 1.05 };
}
const campusLimit = ({ x, y, zoom }: Frame): Frame => ({ x: clamp(x, -1, 1), y: clamp(y, -0.7, 0.7), zoom: clamp(zoom, 0.5, 3) });

function CampusWallpaper({ children }: { children: ReactNode }) {
  const { reframing, frame, change, reset, finish } = useFrame(campusFrame, campusLimit);
  return (
    <>
      <div aria-hidden className={layer}>
        <div
          className={`absolute right-0 bottom-36 aspect-[460/260] w-[min(87dvh,94vw)] origin-bottom sm:w-[min(87dvh,58vw)] ${frame ? "" : campusDefault}`}
          style={frame ? { transform: `translate(${frame.x * 100}vw, ${frame.y * 100}dvh) scale(${frame.zoom})` } : undefined}
        >
          {children}
        </div>
      </div>
      {reframing && (
        <FrameEditor
          frame={frame ?? campusDefaultFrame()}
          minZoom={0.5}
          onChange={change}
          onDrag={(from, dx, dy) => change({ ...from, x: from.x + dx / window.innerWidth, y: from.y + dy / window.innerHeight })}
          onReset={reset}
          onFinish={finish}
        />
      )}
    </>
  );
}

/* Uploaded photo. It always covers the window; x and y pick which part shows, from 0 to 1. */
const centred: Frame = { x: 0.5, y: 0.5, zoom: 1 };
const photoLimit = ({ x, y, zoom }: Frame): Frame => ({ x: clamp(x, 0, 1), y: clamp(y, 0, 1), zoom: clamp(zoom, 1, 3) });

function PhotoWallpaper({ photo }: { photo: Photo }) {
  const { reframing, frame: saved, change, reset, finish } = useFrame(photoFrame, photoLimit);
  const frame = saved ?? centred;
  const ratio = photo.width / photo.height;

  function drag(from: Frame, dx: number, dy: number) {
    const width = Math.max(window.innerWidth, window.innerHeight * ratio) * from.zoom;
    const spareX = width - window.innerWidth;
    const spareY = width / ratio - window.innerHeight;
    change({
      ...from,
      x: spareX > 1 ? from.x - dx / spareX : from.x,
      y: spareY > 1 ? from.y - dy / spareY : from.y,
    });
  }

  return (
    <>
      <div aria-hidden className={layer}>
        {/* eslint-disable-next-line @next/next/no-img-element -- a local blob, nothing to optimise */}
        <img
          src={photo.url}
          alt=""
          className="absolute max-w-none"
          style={{
            width: `calc(max(100vw, 100dvh * ${ratio}) * ${frame.zoom})`,
            aspectRatio: ratio,
            left: `${frame.x * 100}%`,
            top: `${frame.y * 100}%`,
            transform: `translate(${frame.x * -100}%, ${frame.y * -100}%)`,
          }}
        />
      </div>
      {reframing && <FrameEditor frame={frame} minZoom={1} onChange={change} onDrag={drag} onReset={reset} onFinish={finish} />}
    </>
  );
}

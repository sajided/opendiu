"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { startFinder, type Corners } from "./scan";

/** Keep the outline through this many misses, so it doesn't flicker. */
const MISSES_ALLOWED = 4;

/** Glides towards the new corners when they are close, and jumps when the camera has moved to another page. */
function follow(from: Corners | null, to: Corners): Corners {
  if (!from || from.some((corner, i) => Math.hypot(corner.x - to[i].x, corner.y - to[i].y) > 0.08)) return to;
  return from.map((corner, i) => ({ x: (corner.x + to[i].x) / 2, y: (corner.y + to[i].y) / 2 })) as Corners;
}

function explain(error: unknown) {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") return "The camera is blocked. Allow it for this site in your browser settings, or use another way to add your photo.";
  if (name === "NotFoundError") return "No camera was found on this device.";
  return "The camera couldn't start. Another app may be using it.";
}

/** Full-screen camera that outlines the page it sees. It stays open, so several pages can be photographed in a row. */
export function ScanCamera({ onPhoto, onFallback, onClose }: {
  /** Adds the photo, and returns what to tell the student. */
  onPhoto: (photo: File) => Promise<string>;
  /** Opens the phone's own camera app, or a file picker on a computer. */
  onFallback: () => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [corners, setCorners] = useState<Corners | null>(null);
  const [problem, setProblem] = useState("");
  const [message, setMessage] = useState("");
  const [taking, setTaking] = useState(false);

  // Closes before the dialog leaves the page, so the browser can return the focus to the button that opened it.
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  useEffect(() => {
    const element = video.current;
    let stopped = false;
    let stream: MediaStream | null = null;
    async function start() {
      try {
        const camera = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 3840 }, height: { ideal: 2160 } },
        });
        // The student may have closed the camera while the browser was asking for permission.
        if (stopped || !element) return camera.getTracks().forEach((track) => track.stop());
        stream = camera;
        camera.getVideoTracks()[0].onended = () => setProblem("The camera stopped. Close this and open it again.");
        element.srcObject = camera;
        await element.play();
      } catch (error) {
        if (!stopped) setProblem(explain(error));
      }
    }
    start();
    return () => {
      stopped = true;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    const finder = startFinder();
    let stopped = false;
    let misses = 0;
    async function watch() {
      while (!stopped) {
        const element = video.current;
        if (element && element.videoWidth && element.readyState >= 2) {
          const found = await finder.find(element, element.videoWidth, element.videoHeight);
          if (stopped) return;
          misses = found ? 0 : misses + 1;
          if (found) setCorners((current) => follow(current, found));
          else if (misses > MISSES_ALLOWED) setCorners(null);
        }
        await new Promise((resolve) => setTimeout(resolve, 80));
      }
    }
    watch();
    return () => {
      stopped = true;
      finder.stop();
    };
  }, []);

  async function takePhoto() {
    const element = video.current;
    if (taking || !element?.videoWidth) return;
    setTaking(true);
    setMessage("Adding the page…");
    const canvas = document.createElement("canvas");
    canvas.width = element.videoWidth;
    canvas.height = element.videoHeight;
    canvas.getContext("2d")?.drawImage(element, 0, 0);
    const photo = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.95));
    canvas.width = 0;
    setMessage(photo ? await onPhoto(new File([photo], "The photo", { type: "image/jpeg" })) : "The photo couldn't be taken. Try again.");
    setTaking(false);
  }

  const onSize = () => {
    if (video.current?.videoWidth) setSize({ width: video.current.videoWidth, height: video.current.videoHeight });
  };
  const ratio = size ? size.width / size.height : 3 / 4;

  return (
    <dialog
      ref={dialog}
      aria-label="Scan pages"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="fixed inset-0 m-0 size-full max-h-none max-w-none overflow-y-auto bg-ink text-white"
    >
      <div className="flex min-h-full flex-col gap-3 p-3">
        {problem ? (
          <div className="m-auto max-w-sm text-center">
            <p role="alert">{problem}</p>
            <button type="button" onClick={onFallback} className="mt-4 min-h-11 rounded-md bg-white px-5 font-medium text-ink">Choose another way</button>
          </div>
        ) : (
          <>
            <p role="status" className="min-h-6 text-center">{!size ? "Starting the camera…" : corners ? "Page found" : "Fit the whole page in view, on a darker surface."}</p>
            <div className="grid flex-1 place-items-center">
              <div className="relative" style={{ aspectRatio: ratio, width: `min(100%, calc((100dvh - 11rem) * ${ratio}))` }}>
                <video ref={video} playsInline muted onLoadedMetadata={onSize} onResize={onSize} aria-label="Camera" className="size-full" />
                {corners && (
                  <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="pointer-events-none absolute inset-0 size-full">
                    {["#131313", "#fff"].map((colour, i) => (
                      <polygon key={colour} points={corners.map(({ x, y }) => `${x * 100},${y * 100}`).join(" ")} fill="#fff" fillOpacity={i * 0.2} stroke={colour} strokeWidth={i ? 3 : 6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                    ))}
                  </svg>
                )}
              </div>
            </div>
          </>
        )}
        <p role="status" className="min-h-6 text-center">{message}</p>
        <div className="grid grid-cols-3 items-center">
          <button type="button" onClick={onClose} className="min-h-11 justify-self-start rounded-md px-4 font-medium hover:bg-white/15">{message && !taking ? "Done" : "Close"}</button>
          {!problem && (
            <button type="button" aria-label="Take photo" aria-disabled={taking || !size} onClick={takePhoto} className="col-start-2 size-16 justify-self-center rounded-full border-4 border-ink bg-white outline-3 outline-white aria-disabled:opacity-50" />
          )}
        </div>
      </div>
    </dialog>
  );
}

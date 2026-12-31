"use client";

import { useSyncExternalStore } from "react";
import { createStored } from "./storage";

export type Photo = { url: string; width: number; height: number; dark: boolean };
type Saved = { blob: Blob; width: number; height: number; dark: boolean };
type State = { loaded: boolean; photo: Photo | null };

const MAX_SIDE = 2560;
const choice = createStored("opendiu:wallpaper");
export const photoFrame = createStored("opendiu:photo-frame");

const initial: State = { loaded: false, photo: null };
let state = initial;
let started = false;
const listeners = new Set<() => void>();

function set(saved: Saved | null) {
  if (state.photo) URL.revokeObjectURL(state.photo.url);
  state = {
    loaded: true,
    photo: saved && { url: URL.createObjectURL(saved.blob), width: saved.width, height: saved.height, dark: saved.dark },
  };
  listeners.forEach((listener) => listener());
}

/** Photos are too big for localStorage, so the one photo lives in IndexedDB. */
function database<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const opening = indexedDB.open("opendiu", 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore("wallpaper");
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result;
      const transaction = db.transaction("wallpaper", mode);
      const request = run(transaction.objectStore("wallpaper"));
      transaction.oncomplete = () => { db.close(); resolve(request.result); };
      transaction.onabort = () => { db.close(); reject(transaction.error); };
    };
  });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    database<Saved | undefined>("readonly", (store) => store.get("photo")).then((saved) => set(saved ?? null), () => set(null));
  }
  return () => {
    listeners.delete(listener);
  };
}

/** `photo` is set only while it is the chosen wallpaper; `uploaded` is set whenever one is saved. */
export function useWallpaper() {
  const chosen = choice.useValue();
  const { loaded, photo } = useSyncExternalStore(subscribe, () => state, () => initial);
  const wantsPhoto = chosen === "photo";
  return {
    ready: chosen !== null && (!wantsPhoto || loaded),
    uploaded: photo,
    photo: wantsPhoto ? photo : null,
  };
}

export function chooseWallpaper(which: "campus" | "photo") {
  choice.save(which);
}

function averageBrightness(image: ImageBitmap) {
  const canvas = new OffscreenCanvas(32, 32);
  const context = canvas.getContext("2d")!;
  context.drawImage(image, 0, 0, 32, 32);
  const { data } = context.getImageData(0, 0, 32, 32);
  let total = 0;
  for (let i = 0; i < data.length; i += 4) total += data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
  return total / (data.length / 4);
}

/** Shrinks the image, saves it in this browser and makes it the wallpaper. Returns an error message, or "". */
export async function uploadPhoto(file: File) {
  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file);
  } catch {
    return "That file couldn't be opened as an image. Try a JPG, PNG or WebP.";
  }
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#dddbd8";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.88 });
    const saved: Saved = { blob, width, height, dark: averageBrightness(image) < 145 };
    await database("readwrite", (store) => store.put(saved, "photo"));
    photoFrame.save("");
    set(saved);
    chooseWallpaper("photo");
    return "";
  } catch {
    return "Your browser couldn't save the photo. It may be out of storage or in private mode.";
  } finally {
    image.close();
  }
}

export async function removePhoto() {
  try {
    await database("readwrite", (store) => store.delete("photo"));
  } catch {
    return "Your browser couldn't remove the photo.";
  }
  chooseWallpaper("campus");
  photoFrame.save("");
  set(null);
  return "";
}

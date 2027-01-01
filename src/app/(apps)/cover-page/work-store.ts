"use client";

import { useSyncExternalStore } from "react";
import type { ScanSettings } from "./scan";

/** A photographed page. `photo` is kept so the page can be adjusted again. */
export type Scan = ScanSettings & { id: string; kind: "scan"; photo: Blob; width: number; height: number; page: Blob };
export type AttachedPdf = { id: string; kind: "pdf"; file: Blob; name: string; pages: number };
export type WorkItem = Scan | AttachedPdf;
/** `url` shows the finished page of a scan. It is "" for a PDF. */
export type ShownItem = WorkItem & { url: string };

type State = { loaded: boolean; items: ShownItem[] };

const initial: State = { loaded: false, items: [] };
let state = initial;
let started = false;
const listeners = new Set<() => void>();

function show(items: ShownItem[]) {
  const kept = new Set(items.map((item) => item.url));
  for (const { url } of state.items) if (url && !kept.has(url)) URL.revokeObjectURL(url);
  state = { loaded: true, items };
  listeners.forEach((listener) => listener());
}

function withUrl(item: WorkItem): ShownItem {
  return { ...item, url: item.kind === "scan" ? URL.createObjectURL(item.page) : "" };
}

/**
 * Runs one change on this app's own database. It is separate from the wallpaper's,
 * so changing one never affects the other.
 */
function database<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const opening = indexedDB.open("opendiu-cover-page", 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore("work");
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result;
      const transaction = db.transaction("work", mode);
      const request = run(transaction.objectStore("work"));
      transaction.oncomplete = () => { db.close(); resolve(request.result); };
      transaction.onabort = () => { db.close(); reject(transaction.error); };
    };
  });
}

/** Saves a change and the current order together. Returns false if the browser refused. */
async function save(change?: (store: IDBObjectStore) => void) {
  const order = state.items.map((item) => item.id);
  try {
    await database("readwrite", (store) => {
      change?.(store);
      return store.put(order, "order");
    });
    return true;
  } catch {
    return false;
  }
}

async function load() {
  try {
    const saved = await database<(WorkItem | string[])[]>("readonly", (store) => store.getAll());
    const order = saved.find((entry) => Array.isArray(entry)) ?? [];
    const items = saved.filter((entry): entry is WorkItem => !Array.isArray(entry));
    // Items missing from the order, such as ones added in another tab, go last.
    const place = (item: WorkItem) => (order.includes(item.id) ? order.indexOf(item.id) : order.length);
    show(items.sort((a, b) => place(a) - place(b)).map(withUrl));
  } catch {
    show([]);
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (!started) {
    started = true;
    load();
  }
  return () => {
    listeners.delete(listener);
  };
}

/** The student's scans and PDFs, in page order. `loaded` is false until the browser has read them. */
export function useWork() {
  return useSyncExternalStore(subscribe, () => state, () => initial);
}

/** A name for a new item. crypto.randomUUID() would need HTTPS, which testing on a phone over Wi-Fi doesn't have. */
export function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** Adds an item, or replaces the one with the same id. Returns false if it couldn't be saved on the device. */
export function putItem(item: WorkItem) {
  const exists = state.items.some((other) => other.id === item.id);
  const shown = withUrl(item);
  show(exists ? state.items.map((other) => (other.id === item.id ? shown : other)) : [...state.items, shown]);
  return save((store) => store.put(item, item.id));
}

export function removeItem(id: string) {
  show(state.items.filter((item) => item.id !== id));
  return save((store) => store.delete(id));
}

/** Moves an item one place earlier (-1) or later (1). */
export function moveItem(id: string, by: -1 | 1) {
  const items = [...state.items];
  const from = items.findIndex((item) => item.id === id);
  const [item] = items.splice(from, 1);
  items.splice(from + by, 0, item);
  show(items);
  return save();
}

export function removeAll() {
  show([]);
  return save((store) => store.clear());
}

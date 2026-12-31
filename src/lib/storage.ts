"use client";

import { useSyncExternalStore } from "react";

/** A string kept in this browser and shared between components and tabs. */
export function createStored(key: string) {
  const listeners = new Set<() => void>();

  function subscribe(listener: () => void) {
    listeners.add(listener);
    window.addEventListener("storage", listener);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", listener);
    };
  }

  function read() {
    try {
      return localStorage.getItem(key) ?? "";
    } catch {
      return "";
    }
  }

  return {
    /** The saved text, "" if there is none, or null until the browser has loaded it. */
    useValue: () => useSyncExternalStore(subscribe, read, () => null),
    /** Returns false if the browser refused to store it. */
    save(value: string) {
      try {
        localStorage.setItem(key, value);
      } catch {
        return false;
      }
      listeners.forEach((listener) => listener());
      return true;
    },
  };
}

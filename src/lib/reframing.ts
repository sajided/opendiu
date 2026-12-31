"use client";

import { useSyncExternalStore } from "react";

let on = false;
const listeners = new Set<() => void>();

/** Whether the home wallpaper is being repositioned right now. */
export const isReframing = () => on;

export function setReframing(value: boolean) {
  on = value;
  listeners.forEach((listener) => listener());
}

export function useReframing() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    isReframing,
    () => false,
  );
}

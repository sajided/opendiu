"use client";

import { usePathname, useRouter } from "next/navigation";
import { createContext, use, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { searchApps } from "@/apps/registry";
import { isReframing, setReframing } from "@/lib/reframing";
import { useWallpaper } from "@/lib/wallpaper";
import { AboutBar, AboutWindow } from "./about";
import { Dock } from "./dock";
import { Header } from "./header";
import { AppIcon } from "./icons";

const OpenSearch = createContext<() => void>(() => {});
export const useOpenSearch = () => use(OpenSearch);


export function Shell({ children }: { children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const photo = useWallpaper().photo;
  const path = usePathname();
  const onPhoto = path === "/" && photo;
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [about, setAbout] = useState(false);

  const results = searchApps(query).map(({ id, name, summary, status, tile, Icon }) => ({ id, name, summary, soon: status === "soon", icon: { ...tile, Icon } }));

  function open() {
    if (dialog.current?.open || isReframing()) return;
    setQuery("");
    setActive(0);
    dialog.current?.showModal();
  }

  function go(id: string) {
    dialog.current?.close();
    router.push(`/${id}`);
  }

  // The wallpaper editor only exists on Home. Leaving, such as with the Back button, ends it.
  useEffect(() => {
    if (path !== "/") setReframing(false);
  }, [path]);

  useEffect(() => {
    function onKey(event: globalThis.KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (dialog.current?.open) dialog.current.close();
        else open();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  function onInputKey(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing || results.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((active + step + results.length) % results.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      go(results[active].id);
    }
  }

  return (
    <OpenSearch value={open}>
      {/* Over an uploaded photo, text turns white or black to stay readable. */}
      <div data-tone={onPhoto ? (onPhoto.dark ? "light" : "dark") : undefined}>
        <div className="flex min-h-dvh flex-col">
          <Header />
          {children}
          {path !== "/" && <footer className="pb-14"><AboutBar onAbout={() => setAbout(true)} /></footer>}
        </div>
        <Dock onFind={open} onAbout={() => setAbout(true)} />
      </div>
      {about && <AboutWindow onClose={() => setAbout(false)} />}
      <dialog
        ref={dialog}
        aria-label="Find an app"
        onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
        className="mx-auto mt-[14dvh] w-[min(34rem,calc(100%-2rem))] overflow-hidden rounded-2xl bg-white text-ink shadow-2xl backdrop:bg-ground/80"
      >
        <div className="flex items-center gap-3 border-b border-line pr-3 pl-5">
          <input
            id="search"
            autoFocus
            autoComplete="off"
            role="combobox"
            aria-expanded="true"
            aria-controls="search-results"
            aria-activedescendant={results[active] && `result-${results[active].id}`}
            aria-label="App name"
            placeholder="Find an app"
            value={query}
            onChange={(event) => { setQuery(event.target.value); setActive(0); }}
            onKeyDown={onInputKey}
            className="h-16 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-muted"
          />
          <button type="button" onClick={() => dialog.current?.close()} className="min-h-11 rounded-lg px-3 text-muted hover:text-ink">Close</button>
        </div>
        <ul id="search-results" role="listbox" aria-label="Results" className="max-h-[50dvh] overflow-y-auto p-2">
          {results.map((result, index) => (
            <li
              key={result.id}
              id={`result-${result.id}`}
              role="option"
              aria-selected={index === active}
              onPointerMove={() => setActive(index)}
              onClick={() => go(result.id)}
              className="flex cursor-pointer items-center gap-4 rounded-xl p-3 aria-selected:bg-ground"
            >
              <AppIcon {...result.icon} className="w-11 shrink-0" />
              <span className="min-w-0 flex-1">
                <span className="block font-medium">{result.name}</span>
                <span className="block text-sm text-muted">{result.summary}</span>
              </span>
              {result.soon && <span className="text-sm text-muted">Soon</span>}
            </li>
          ))}
        </ul>
        {results.length === 0 && <p role="status" className="px-5 pb-6 text-muted">No app matches “{query}”.</p>}
      </dialog>
    </OpenSearch>
  );
}

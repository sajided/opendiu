"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { apps } from "@/apps/registry";
import { AppIcon, findIcon, homeIcon } from "./icons";

/**
 * Always visible on Home. On other pages it hides until the mouse reaches the bottom edge,
 * or until someone presses the Apps button, which also works by touch and keyboard.
 * Icons grow on hover and keyboard focus. The sizing is all CSS: see .dock in globals.css.
 */
export function Dock({ onFind }: { onFind: () => void }) {
  const path = usePathname();
  const home = path === "/";
  const [open, setOpen] = useState(false);
  const area = useRef<HTMLDivElement>(null);
  const handle = useRef<HTMLButtonElement>(null);
  const closing = useRef<ReturnType<typeof setTimeout>>(undefined);
  const links = [
    { href: "/", name: "Home", icon: homeIcon },
    ...apps.map((app) => ({ href: `/${app.id}`, name: app.name, icon: { ...app.tile, Icon: app.Icon } })),
  ];

  useEffect(() => () => clearTimeout(closing.current), []);

  // Pressing anywhere else closes it. Touch screens have no "mouse left" to rely on.
  useEffect(() => {
    if (!open) return;
    function onPress(event: globalThis.PointerEvent) {
      if (!area.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPress);
    return () => document.removeEventListener("pointerdown", onPress);
  }, [open]);

  function onEnter(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    clearTimeout(closing.current);
    setOpen(true);
  }

  function onLeave(event: PointerEvent) {
    if (event.pointerType !== "mouse") return;
    // A short wait, so that slipping off an icon doesn't close it.
    clearTimeout(closing.current);
    closing.current = setTimeout(() => setOpen(false), 400);
  }

  function onHandle(event: MouseEvent) {
    // The mouse has already opened it by getting here, so a click shouldn't close it again.
    const byMouse = (event.nativeEvent as globalThis.PointerEvent).pointerType === "mouse";
    setOpen(byMouse || !open);
  }

  function onBlur(event: FocusEvent) {
    if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key !== "Escape" || !open || home) return;
    setOpen(false);
    handle.current?.focus();
  }

  const shown = home || open;
  return (
    <div
      ref={area}
      className="dock-area"
      data-home={home || undefined}
      data-hidden={!shown || undefined}
      onPointerEnter={onEnter}
      onPointerLeave={onLeave}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
    >
      {!home && (
        <>
          <div aria-hidden className="dock-edge" />
          <button ref={handle} type="button" aria-expanded={open} aria-controls="dock" onClick={onHandle} className="dock-handle">
            <span>Apps</span>
          </button>
        </>
      )}
      <nav id="dock" aria-label="Dock" inert={!shown}>
        <ul className="dock">
          {links.map(({ href, name, icon }) => (
            <li key={href}>
              <Link href={href} aria-label={name} aria-current={path === href ? "page" : undefined} onClick={() => setOpen(false)}>
                <AppIcon {...icon} />
              </Link>
              <span aria-hidden className="tip">{name}</span>
            </li>
          ))}
          <li>
            <button type="button" onClick={() => { setOpen(false); onFind(); }} aria-label="Find an app"><AppIcon {...findIcon} /></button>
            <span aria-hidden className="tip">Find</span>
          </li>
        </ul>
      </nav>
      {home && <Notice />}
    </div>
  );
}

/** Home shows this under the dock. Other pages show it at the end of the page. */
export function Notice() {
  return (
    <div className="flex min-h-11 items-center px-5 text-sm sm:px-7">
      <p className="max-sm:mx-auto">Community-run. Not an official DIU service</p>
    </div>
  );
}

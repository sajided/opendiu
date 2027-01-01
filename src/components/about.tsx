"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { apps } from "@/apps/registry";
import { AppIcon, homeIcon } from "./icons";
import team from "./team.webp";

const repo = "https://github.com/sajided/opendiu";

/** `github` is optional. Leave it out until the person has given their address. */
const members: { name: string; github?: string; linkedIn: string }[] = [
  { name: "MD Sajid Ali", github: "https://github.com/sajided", linkedIn: "https://www.linkedin.com/in/sajid-ali-3b922b27a/" },
  { name: "Bijon Sarkar", linkedIn: "https://www.linkedin.com/in/bijan-sarkar-bapon-0097b6408/" },
  { name: "Md. Junaid Al Habib Siam", linkedIn: "https://www.linkedin.com/in/md-junaid-al-habib-siam-226aa2371/" },
];

const links = [
  { name: "Source code", detail: "Everything is open on GitHub", href: repo },
  { name: "Report a problem", detail: "Tell us what broke, or suggest an idea", href: `${repo}/issues` },
  { name: "How to contribute", detail: "Add an app, fix a bug or prepare data", href: `${repo}/blob/main/CONTRIBUTING.md` },
  { name: "Contributors", detail: "The people who build OpenDIU", href: `${repo}/graphs/contributors` },
  { name: "The plan", detail: "Why OpenDIU exists and what comes next", href: `${repo}/blob/main/docs/blueprint.md` },
  { name: "MIT License", detail: "Free to use, change and share", href: `${repo}/blob/main/LICENSE` },
];

/** GitHub's own mark, used only to link to the project there. */
function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden className="size-4.5">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}

/** The GitHub link and About us button. Under the dock on Home, and at the end of other pages. */
export function AboutBar({ onAbout }: { onAbout: () => void }) {
  // The buttons look 32 px high. The invisible ::after makes the area you can press 44 px.
  const chip = "relative flex h-8 items-center justify-center rounded-md bg-white text-ink text-shadow-none shadow-sm after:absolute after:-inset-1.5 hover:bg-ground";

  return (
    <div className="flex min-h-11 items-center gap-3 px-5 max-sm:justify-center sm:px-7">
      <a href={repo} target="_blank" rel="noreferrer" aria-label="OpenDIU on GitHub, opens in a new tab" className={`${chip} w-8`}>
        <GitHubMark />
      </a>
      <button type="button" aria-haspopup="dialog" onClick={onAbout} className={`${chip} px-3 text-sm font-medium`}>
        About us
      </button>
    </div>
  );
}

type Position = { left: number; top: number };

/** A small desktop-style window. The page behind it still works. It opens centred each time. */
export function AboutWindow({ onClose }: { onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const grab = useRef<{ x: number; y: number; from: Position } | null>(null);
  const [position, setPosition] = useState<Position | null>(null);
  const [full, setFull] = useState(false);

  // Move the keyboard into the window, and back to where it was afterwards.
  useEffect(() => {
    const before = document.activeElement;
    box.current?.focus();
    return () => {
      if (before instanceof HTMLElement) before.focus();
    };
  }, []);

  /** Keeps the whole width on screen, and at least the title bar's height. */
  function moveTo({ left, top }: Position) {
    if (!box.current) return;
    setPosition({
      left: Math.max(8, Math.min(left, window.innerWidth - box.current.offsetWidth - 8)),
      top: Math.max(8, Math.min(top, window.innerHeight - 56)),
    });
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    if (full || event.button !== 0 || (event.target as Element).closest("button") || !box.current) return;
    const { left, top } = box.current.getBoundingClientRect();
    grab.current = { x: event.clientX, y: event.clientY, from: { left, top } };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event: PointerEvent) {
    if (!grab.current) return;
    const { x, y, from } = grab.current;
    moveTo({ left: from.left + event.clientX - x, top: from.top + event.clientY - y });
  }

  function release() {
    grab.current = null;
  }

  function onBarKey(event: KeyboardEvent) {
    const step = { ArrowLeft: [-24, 0], ArrowRight: [24, 0], ArrowUp: [0, -24], ArrowDown: [0, 24] }[event.key];
    if (!step || full || event.target !== event.currentTarget || !box.current) return;
    event.preventDefault();
    const { left, top } = box.current.getBoundingClientRect();
    moveTo({ left: left + step[0], top: top + step[1] });
  }

  const control = "grid size-11 place-items-center text-muted -outline-offset-4 hover:bg-line hover:text-ink";
  const memberLink = "flex min-h-11 items-center text-sm underline underline-offset-4 -outline-offset-2";
  const row = "flex min-h-11 items-center gap-3 rounded-md px-2 py-2 -outline-offset-2 hover:bg-ground";
  const place = full
    ? "inset-2"
    : `w-[min(38rem,calc(100vw-1rem))] max-h-[min(38rem,calc(100dvh-1rem))] ${position ? "" : "inset-0 m-auto h-fit"}`;

  return (
    <div
      ref={box}
      role="dialog"
      aria-labelledby="about-title"
      tabIndex={-1}
      onKeyDown={(event) => event.key === "Escape" && onClose()}
      // min() brings the window back into view if the browser is made smaller.
      style={position && !full ? { left: `max(8px, min(${position.left}px, 100vw - min(38rem, 100vw - 1rem) - 8px))`, top: `min(${position.top}px, 100dvh - 56px)` } : undefined}
      className={`fixed z-20 flex flex-col overflow-clip rounded-xl bg-white text-ink shadow-2xl outline-none ${place}`}
    >
      <div
        role="group"
        tabIndex={0}
        aria-label="Title bar. Drag it, or use the arrow keys, to move the window."
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
        onKeyDown={onBarKey}
        className={`flex shrink-0 touch-none items-center border-b border-line bg-ground pl-4 -outline-offset-4 select-none ${full ? "" : "cursor-grab active:cursor-grabbing"}`}
      >
        <h2 id="about-title" className="mr-auto text-sm font-medium">About us</h2>
        <button type="button" onClick={() => setFull(!full)} aria-label={full ? "Restore window size" : "Maximise window"} className={`${control} max-sm:hidden`}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden className="size-4">
            {full ? <path d="M5.500 5.500v-3h8v8h-3M2.500 5.500h8v8h-8Z" /> : <path d="M3 3h10v10H3Z" />}
          </svg>
        </button>
        <button type="button" onClick={onClose} aria-label="Close window" className={control}>
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden className="size-4">
            <path d="m3.500 3.500 9 9M12.500 3.500l-9 9" />
          </svg>
        </button>
      </div>

      <div className="relative min-h-0 space-y-7 overflow-y-auto overscroll-contain p-5 sm:p-6">
        <div className="flex items-center gap-4">
          <AppIcon {...homeIcon} className="w-14 shrink-0" />
          <div>
            <p className="text-xl font-medium">OpenDIU</p>
            <p className="text-muted">Free student apps for Daffodil International University, built by students.</p>
          </div>
        </div>

        <section>
          <h3 className="font-medium">Who we are</h3>
          <p className="mt-1">
            We are DomRoom developers. We are building OpenDIU as an open-source platform, so everyone in the community can maintain it and keep it going for a long time.
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element -- already sized, and a static site can't optimise it */}
          <img
            src={team.src}
            width={team.width}
            height={team.height}
            alt="The three DomRoom developers working together on laptops at the AI Builders Congress"
            className="mt-4 h-auto w-full max-w-2xl rounded-xl"
          />
          <h4 className="mt-4 text-sm text-muted">Members</h4>
          <ul className="mt-1 max-w-2xl divide-y divide-line border-y border-line">
            {members.map(({ name, github, linkedIn }) => (
              <li key={name} className="flex items-center justify-between gap-3">
                <span>{name}</span>
                <span className="flex shrink-0 gap-4">
                  {github && <a href={github} target="_blank" rel="noreferrer" aria-label={`${name} on GitHub, opens in a new tab`} className={memberLink}>GitHub</a>}
                  <a href={linkedIn} target="_blank" rel="noreferrer" aria-label={`${name} on LinkedIn, opens in a new tab`} className={memberLink}>LinkedIn</a>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h3 className="font-medium">Apps</h3>
          <ul className="-mx-2 mt-1 grid sm:grid-cols-2">
            {apps.map(({ id, name, status, tile, Icon }) => (
              <li key={id}>
                <Link href={`/${id}`} onClick={onClose} className={row}>
                  <AppIcon {...tile} Icon={Icon} className="w-8 shrink-0 ring-1 ring-line" />
                  <span className="mr-auto">{name}</span>
                  {status === "soon" && <span className="text-sm text-muted">Soon</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h3 className="font-medium">Links</h3>
          <ul className="-mx-2 mt-1 grid sm:grid-cols-2">
            {links.map(({ name, detail, href }) => (
              <li key={href}>
                <a href={href} target="_blank" rel="noreferrer" className={row}>
                  <span>
                    <span className="block underline decoration-line underline-offset-4">{name}<span className="sr-only">, opens in a new tab</span></span>
                    <span className="block text-sm text-muted">{detail}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h3 className="font-medium">Your data</h3>
          <p className="mt-1">
            There are no accounts. Your profile, photos and scanned pages stay in this browser and are never uploaded.{" "}
            <Link href="/settings#profile" onClick={onClose} className="underline underline-offset-4">See your profile</Link>
          </p>
        </section>

        <p className="border-t border-line pt-4 text-sm text-muted">This is a community project, not an official university service.</p>
      </div>
    </div>
  );
}

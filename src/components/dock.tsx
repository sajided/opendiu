"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { apps } from "@/apps/registry";
import { AppIcon, findIcon, homeIcon } from "./icons";

/** Icons grow on hover and keyboard focus. The sizing is all CSS: see .dock in globals.css. */
export function Dock({ onFind }: { onFind: () => void }) {
  const path = usePathname();
  const links = [
    { href: "/", name: "Home", icon: homeIcon },
    ...apps.map((app) => ({ href: `/${app.id}`, name: app.name, icon: { ...app.tile, Icon: app.Icon } })),
  ];

  return (
    <div className="dock-area" data-home={path === "/" || undefined}>
      <nav aria-label="Dock">
        <ul className="dock">
          {links.map(({ href, name, icon }) => (
            <li key={href}>
              <Link href={href} aria-label={name} aria-current={path === href ? "page" : undefined}>
                <AppIcon {...icon} />
              </Link>
              <span aria-hidden className="tip">{name}</span>
            </li>
          ))}
          <li>
            <button type="button" onClick={onFind} aria-label="Find an app"><AppIcon {...findIcon} /></button>
            <span aria-hidden className="tip">Find</span>
          </li>
        </ul>
      </nav>
      <div className="flex min-h-11 items-center px-5 text-sm sm:px-7">
        <p className="max-sm:mx-auto">Community-run. Not an official DIU service</p>
      </div>
    </div>
  );
}

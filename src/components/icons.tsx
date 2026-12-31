import type { ComponentType, SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;
type Tile = { background: string; foreground: string; round?: boolean; Icon: ComponentType<IconProps> };

/** A coloured dock tile. Its size follows the width you give it. */
export function AppIcon({ background, foreground, round, Icon, className = "" }: Tile & { className?: string }) {
  return (
    <span
      className={`grid aspect-square place-items-center ${round ? "rounded-full" : "rounded-[22%]"} ${className}`}
      style={{ background, color: foreground }}
    >
      <Icon className="size-[62%]" />
    </span>
  );
}

const line = { fill: "none", stroke: "currentColor", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true } as const;

/** The OpenDIU mark: a graduation cap. */
export function Cap(props: IconProps) {
  return (
    <svg viewBox="0 0 48 48" fill="currentColor" aria-hidden {...props}>
      <path d="M22.300 9.700a4 4 0 0 1 3.400 0l18 8.400a1.500 1.500 0 0 1 0 2.700l-18 8.400a4 4 0 0 1-3.400 0l-18-8.400a1.500 1.500 0 0 1 0-2.700Z" />
      <path d="M12 27.500l8.600 4a8 8 0 0 0 6.800 0l8.600-4V34c0 3-5.400 6-12 6s-12-3-12-6Z" />
      <path d="M41.500 21v12" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export const homeIcon: Tile = { background: "#ff4f9a", foreground: "#ffffff", Icon: Cap };

export const findIcon: Tile = {
  background: "#1fd45f", foreground: "#0c0c0c", round: true,
  Icon: (props) => (
    <svg viewBox="0 0 48 48" {...line} strokeWidth="5" {...props}><circle cx="21" cy="21" r="12" /><path d="m30.500 30.500 9.500 9.500" /></svg>
  ),
};

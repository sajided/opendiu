import type { ComponentType, SVGProps } from "react";
import type { ProfileField } from "@/lib/profile";

export type AppManifest = {
  /** URL and folder name: src/app/(apps)/<id>/ is served at /<id>. */
  id: string;
  name: string;
  /** One line, shown in search and at the top of the app. */
  summary: string;
  /** Extra words people might type in search. */
  keywords: string[];
  status: "ready" | "soon";
  /** Dock tile colours. Keep at least 3:1 contrast. */
  tile: { background: string; foreground: string };
  /** Drawn on a 48 by 48 grid using currentColor. */
  Icon: ComponentType<SVGProps<SVGSVGElement>>;
  /** Shared profile fields this app reads. */
  uses: ProfileField[];
  /** What the app will do. Shown while status is "soon". */
  plan: string[];
};

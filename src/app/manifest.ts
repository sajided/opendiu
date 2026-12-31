import type { MetadataRoute } from "next";

// Required by the static export.
export const dynamic = "force-static";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "OpenDIU",
    short_name: "OpenDIU",
    description: "Open-source, community-run student apps for DIU.",
    start_url: "/",
    display: "standalone",
    background_color: "#dddbd8",
    theme_color: "#dddbd8",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}

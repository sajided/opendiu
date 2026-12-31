import type { Metadata, Viewport } from "next";
import { Anek_Bangla, Inter_Tight } from "next/font/google";
import { Shell } from "@/components/shell";
import "./globals.css";

// No page has Bangla text yet, so don't preload it. The browser fetches it when Bangla appears.
const anek = Anek_Bangla({ variable: "--font-anek", subsets: ["bengali"], preload: false });
const inter = Inter_Tight({ variable: "--font-inter-tight", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: "OpenDIU", template: "%s | OpenDIU" },
  description: "Open-source, community-run student apps for DIU. Not an official university service.",
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: "#dddbd8",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${anek.variable} ${inter.variable}`}>
      <body><Shell>{children}</Shell></body>
    </html>
  );
}

import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Newsreader } from "next/font/google";
import { Suspense } from "react";
import { SiteHeader } from "@/components/shell/SiteHeader";
import { BackgroundStage } from "@/components/stage/BackgroundStage";
import { BACKGROUND_TABS, getSiteSettings } from "@/lib/public/settings";
import { publicAssetUrl } from "@/lib/storage";
import "./globals.css";

const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  // Variable font (weights 200 to 800) with the optical size axis, as in the mockup.
  style: ["normal", "italic"],
  axes: ["opsz"],
});
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "Enertool · Energy, Macro and Cleantech Intelligence",
  description: "A daily brief on energy, macro and tech, plus the cleantech and AI infrastructure companies worth knowing.",
  // Icons come from app/favicon.ico, icon.png and apple-icon.png; this names the home screen shortcut.
  appleWebApp: { title: "Enertool" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#16191D" };

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const settings = await getSiteSettings();
  const urls = Object.fromEntries(BACKGROUND_TABS.map((tab) => [tab, publicAssetUrl(settings.backgrounds[tab])]));

  return (
    <html lang="en" data-palette={settings.palette} className={`${newsreader.variable} ${plexMono.variable}`}>
      <body>
        <Suspense fallback={<div className="bg-stage" aria-hidden="true" />}>
          <BackgroundStage urls={urls} />
        </Suspense>
        <SiteHeader />
        <main className="app-stage">{children}</main>
      </body>
    </html>
  );
}

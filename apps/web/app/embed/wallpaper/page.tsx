import type { Metadata, Viewport } from "next";
import { WallpaperMaker } from "./WallpaperMaker";

/**
 * /embed/wallpaper: draws a lock-screen wallpaper PNG for the mobile app's hidden WebView.
 * Public, never reads cookies, never calls Supabase, no third-party scripts (same CSP as /embed).
 */
export const metadata: Metadata = {
  title: "Do-It wallpaper",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

const CSS = `
html, body { background: transparent !important; margin: 0; height: 100%; overflow: hidden; }
body { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
`;

export default function WallpaperPage() {
  return (
    <>
      <style>{CSS}</style>
      <WallpaperMaker />
    </>
  );
}

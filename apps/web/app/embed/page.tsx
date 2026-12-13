import type { Metadata, Viewport } from "next";
import { EmbedScene } from "./EmbedScene";

/**
 * /embed: the progress scene alone, for the mobile app's WebView.
 * Public (the middleware doesn't run here), never reads cookies, never calls Supabase, no third-party scripts.
 * The scene data arrives by postMessage (see EmbedScene).
 */
export const metadata: Metadata = {
  title: "Do-It scene",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

// Page-only overrides of the global look: transparent, no scrolling, no selection or callouts.
// Static string we control; it only exists on this route.
const EMBED_CSS = `
html, body { background: transparent !important; margin: 0; height: 100%; overflow: hidden; overscroll-behavior: none; }
body { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; touch-action: manipulation; }
`;

export default function EmbedPage() {
  return (
    <>
      <style>{EMBED_CSS}</style>
      <EmbedScene />
    </>
  );
}

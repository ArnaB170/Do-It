"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  EMBED_READY, WALLPAPER_EXPORT, parseWallpaperScene, solidPaint, validateTheme, wallpaperLayout,
  type WallpaperScene,
} from "@do-it/scene-core";
import { themes } from "@do-it/themes";
import { ProgressScene } from "@/lib/scene-renderer";
import { composeWallpaper } from "./compose";

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage: (message: string) => void };
  }
}

/** Time the frozen scene gets before export: layout, and a moment for ambient particles to appear. */
const SETTLE_MS = 1200;

const send = (msg: string) => window.ReactNativeWebView?.postMessage(msg);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function themeFor(id: string): unknown {
  return Object.prototype.hasOwnProperty.call(themes, id) ? themes[id as keyof typeof themes] : undefined;
}

/** Replaces CSS variables (which an SVG image can't resolve) with their fallback font lists. */
function resolveCssVars(xml: string): string {
  const re = /var\(--[a-zA-Z0-9-]+,\s*([^()]*?)\)/g;
  let prev = "";
  let out = xml;
  for (let i = 0; i < 4 && out !== prev; i++) { prev = out; out = out.replace(re, "$1"); }
  return out.replace(/var\(--[a-zA-Z0-9-]+\)/g, "serif");
}

async function rasterizeSvg(svg: SVGSVGElement, width: number, height: number): Promise<HTMLImageElement> {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));
  clone.removeAttribute("class");
  const xml = resolveCssVars(new XMLSerializer().serializeToString(clone));
  const img = new Image();
  img.decoding = "async";
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  await img.decode();
  return img;
}

async function loadFonts(family: string) {
  try {
    await Promise.all([400, 500, 600, 700].map((w) => document.fonts.load(`${w} 32px ${family}`, "Aa0%")));
    await document.fonts.ready;
  } catch { /* fall back to whatever is available */ }
}

/**
 * Starts empty; the host posts a scene message with { width, height, safeTop }, then "export".
 * The scene is rendered frozen (final state for the current progress, no transitions or idle motion).
 */
export function WallpaperMaker() {
  const [scene, setScene] = useState<WallpaperScene | null>(null);
  const sceneRef = useRef<WallpaperScene | null>(null);
  const shownAt = useRef(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const busy = useRef(false);

  const themeId = scene?.themeId;
  const config = useMemo(() => (themeId === undefined ? undefined : themeFor(themeId)), [themeId]);
  const theme = useMemo(() => validateTheme(config).config, [config]);
  const [vw, vh] = theme.meta.viewBox;
  const layout = scene ? wallpaperLayout(scene.width, scene.height, scene.safeTop, vw / vh) : null;
  const dpr = typeof window === "undefined" ? 1 : Math.min(2, window.devicePixelRatio || 1);

  useEffect(() => {
    const exportPng = async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        const s = sceneRef.current;
        const box = boxRef.current;
        if (!s || !box) throw new Error("No task data yet.");
        const wait = shownAt.current + SETTLE_MS - Date.now();
        if (wait > 0) await sleep(wait);
        const svg = box.querySelector("svg");
        if (!svg) throw new Error("The scene did not render.");
        const particles = box.querySelector("canvas");
        const t = validateTheme(themeFor(s.themeId)).config;
        const aspect = t.meta.viewBox[0] / t.meta.viewBox[1];
        const L = wallpaperLayout(s.width, s.height, s.safeTop, aspect);
        const family = getComputedStyle(document.documentElement).getPropertyValue("--font-geist-sans").trim() || "system-ui, sans-serif";
        const fontFamily = `${family}, system-ui, sans-serif`;
        await loadFonts(family);
        const image = await rasterizeSvg(svg, L.scene.w, L.scene.h);
        const canvas = document.createElement("canvas");
        composeWallpaper(canvas, {
          scene: s,
          sceneImage: image,
          particles,
          sceneAspect: aspect,
          background: solidPaint(t.meta.background, t.meta.palette),
          fontFamily,
          now: s.now ?? new Date(),
        });
        const dataUrl = canvas.toDataURL("image/png");
        const png = dataUrl.slice(dataUrl.indexOf(",") + 1);
        canvas.width = canvas.height = 0; // free the memory
        send(JSON.stringify({ type: "wallpaper", png, width: s.width, height: s.height }));
      } catch (e) {
        send(JSON.stringify({ type: "wallpaper-error", message: e instanceof Error ? e.message : "Could not create the image." }));
      } finally {
        busy.current = false;
      }
    };

    const onMessage = (event: Event) => {
      const data = (event as MessageEvent).data;
      if (data === WALLPAPER_EXPORT) { void exportPng(); return; }
      const msg = parseWallpaperScene(data);
      if (!msg) return; // not ours, or malformed: ignore
      sceneRef.current = msg;
      shownAt.current = Date.now();
      setScene(msg);
    };
    // iOS WebViews deliver host messages on window, Android on document.
    window.addEventListener("message", onMessage);
    document.addEventListener("message", onMessage);
    send(EMBED_READY);
    return () => {
      window.removeEventListener("message", onMessage);
      document.removeEventListener("message", onMessage);
    };
  }, []);

  return (
    <main style={{ position: "fixed", inset: 0, overflow: "hidden" }}>
      {scene && layout && (
        <div ref={boxRef} style={{ width: layout.scene.w / dpr, maxWidth: "none" }}>
          {/* key: a new message gives a fresh frozen render (no transition from the previous one) */}
          <ProgressScene
            key={shownAt.current}
            config={config}
            steps={scene.steps}
            deadline={scene.deadline}
            now={scene.now ?? new Date(shownAt.current)}
            title={scene.title}
            frozen
          />
        </div>
      )}
    </main>
  );
}

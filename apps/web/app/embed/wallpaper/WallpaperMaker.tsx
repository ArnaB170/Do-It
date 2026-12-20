"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  EMBED_READY, WALLPAPER_EXPORT, WALLPAPER_EXPORT_SCENE, WALLPAPER_EXPORT_SCENE_FRAMES, WALLPAPER_MAX_SIDE, derive, parseWallpaperScene, solidPaint, validateTheme, wallpaperLayout,
  type WallpaperScene,
} from "@do-it/scene-core";
import { themes } from "@do-it/themes";
import { ProgressScene } from "@/lib/scene-renderer";
import { LOFI_H, LOFI_W, computeLofiStatus } from "@/lib/scene-renderer/lofi-desk-logic";
import { renderLofiSeamlessLoopFrame } from "@/lib/scene-renderer/lofi-desk-render";
import { composeSceneOnly, composeWallpaper } from "./compose";

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage: (message: string) => void };
  }
}

/** Time the frozen scene gets before export: layout, and a moment for ambient particles to appear. */
const SETTLE_MS = 1200;

const send = (msg: string) => window.ReactNativeWebView?.postMessage(msg);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Polls (with timers, not animation frames: a hidden WebView may not paint) until get() returns a value. */
async function waitFor<T>(get: () => T | null | undefined, timeoutMs: number): Promise<T | null> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const v = get();
    if (v) return v;
    if (Date.now() > end) return null;
    await sleep(50);
  }
}

/** How long "export" waits for the task data and for the scene to be drawn. */
const WAIT_MS = 8000;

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
  const [liveMode, setLiveMode] = useState(false);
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
    const exportPng = async (mode: "full" | "scene" | "scene-frames") => {
      if (busy.current) return;
      busy.current = true;
      try {
        // The host sends the scene and "export" back to back, so the scene may not be drawn yet
        // (React renders it on the next tick), or, on some WebViews, may not even have arrived.
        const s = await waitFor(() => sceneRef.current, WAIT_MS);
        if (!s) throw new Error("No task data yet.");
        const box = await waitFor(() => {
          const el = boxRef.current;
          return el && el.dataset.shown === String(shownAt.current) && (el.querySelector("svg") || el.querySelector("canvas[data-pixel-scene]")) ? el : null;
        }, WAIT_MS);
        if (!box) throw new Error("The scene did not render.");
        const settleMs = mode === "scene-frames" ? 450 : SETTLE_MS;
        const wait = shownAt.current + settleMs - Date.now();
        if (wait > 0) await sleep(wait);
        const pixelCanvas = box.querySelector<HTMLCanvasElement>("canvas[data-pixel-scene]");
        const svg = box.querySelector("svg");
        if (!pixelCanvas && !svg) throw new Error("The scene did not render.");
        const particles = pixelCanvas ? null : box.querySelector("canvas");
        const t = validateTheme(themeFor(s.themeId)).config;
        const aspect = t.meta.viewBox[0] / t.meta.viewBox[1];
        const background = solidPaint(t.meta.background, t.meta.palette);

        if (mode === "scene-frames" && t.meta.renderer === "pixel-lofi") {
          const derived = derive(s.steps, s.deadline, s.now ?? new Date());
          const status = computeLofiStatus(derived);
          const tmp = document.createElement("canvas");
          tmp.width = LOFI_W;
          tmp.height = LOFI_H;
          const tctx = tmp.getContext("2d");
          if (!tctx) throw new Error("Canvas is not available.");
          tctx.imageSmoothingEnabled = false;
          const frames: string[] = [];
          const FRAME_COUNT = 16;
          for (let i = 0; i < FRAME_COUNT; i++) {
            tctx.clearRect(0, 0, LOFI_W, LOFI_H);
            renderLofiSeamlessLoopFrame(tctx, status, i / FRAME_COUNT);
            const url = tmp.toDataURL("image/png");
            const b64 = url.slice(url.indexOf(",") + 1);
            if (b64.length >= 100 && b64.startsWith("iVBORw0KGgo")) {
              frames.push(b64);
            }
          }
          tmp.width = tmp.height = 0;
          if (frames.length > 0) {
            send(JSON.stringify({ type: "wallpaper-frames", frames, fps: 16, pixel: true, width: LOFI_W, height: LOFI_H }));
            return;
          }
        }

        if (mode === "scene-frames" && pixelCanvas && pixelCanvas.width > 0 && pixelCanvas.height > 0) {
          const frameW = pixelCanvas.width;
          const frameH = pixelCanvas.height;
          const tmp = document.createElement("canvas");
          tmp.width = frameW;
          tmp.height = frameH;
          const tctx = tmp.getContext("2d");
          if (!tctx) throw new Error("Canvas is not available.");
          tctx.imageSmoothingEnabled = false;
          const frames: string[] = [];
          const FRAME_COUNT = 16;
          for (let i = 0; i < FRAME_COUNT; i++) {
            tctx.clearRect(0, 0, frameW, frameH);
            tctx.drawImage(pixelCanvas, 0, 0, frameW, frameH);
            const url = tmp.toDataURL("image/png");
            const b64 = url.slice(url.indexOf(",") + 1);
            if (b64.length >= 100 && b64.startsWith("iVBORw0KGgo")) {
              frames.push(b64);
            }
            if (i < FRAME_COUNT - 1) await sleep(75);
          }
          tmp.width = tmp.height = 0;
          if (frames.length > 0) {
            send(JSON.stringify({ type: "wallpaper-frames", frames, fps: 12, pixel: true, width: frameW, height: frameH }));
            return;
          }
        }

        const canvas = document.createElement("canvas");
        let outW = s.width;
        let outH = s.height;
        if (mode === "scene" || mode === "scene-frames") {
          outW = s.width;
          outH = Math.max(1, Math.min(WALLPAPER_MAX_SIDE, Math.round(s.width / aspect)));
          const image = pixelCanvas ?? await rasterizeSvg(svg!, outW, outH);
          composeSceneOnly(canvas, { sceneImage: image, particles, background, width: outW, height: outH, pixel: !!pixelCanvas });
        } else {
          const L = wallpaperLayout(s.width, s.height, s.safeTop, aspect);
          const family = getComputedStyle(document.documentElement).getPropertyValue("--font-geist-sans").trim() || "system-ui, sans-serif";
          const fontFamily = `${family}, system-ui, sans-serif`;
          await loadFonts(family);
          const image = pixelCanvas ?? await rasterizeSvg(svg!, L.scene.w, L.scene.h);
          composeWallpaper(canvas, {
            scene: s,
            sceneImage: image,
            particles,
            sceneAspect: aspect,
            background,
            fontFamily,
            now: s.now ?? new Date(),
            pixel: !!pixelCanvas,
          });
        }
        const dataUrl = canvas.toDataURL("image/png");
        const png = dataUrl.slice(dataUrl.indexOf(",") + 1);
        canvas.width = canvas.height = 0; // free the memory
        send(JSON.stringify({ type: "wallpaper", png, width: outW, height: outH }));
      } catch (e) {
        send(JSON.stringify({ type: "wallpaper-error", message: e instanceof Error ? e.message : "Could not create the image." }));
      } finally {
        setLiveMode(false);
        busy.current = false;
      }
    };

    const onMessage = (event: Event) => {
      const data = (event as MessageEvent).data;
      if (data === WALLPAPER_EXPORT) { setLiveMode(false); void exportPng("full"); return; }
      if (data === WALLPAPER_EXPORT_SCENE) { setLiveMode(false); void exportPng("scene"); return; }
      if (data === WALLPAPER_EXPORT_SCENE_FRAMES) { setLiveMode(true); void exportPng("scene-frames"); return; }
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
        <div ref={boxRef} data-shown={shownAt.current} style={{ width: layout.scene.w / dpr, maxWidth: "none" }}>
          {/* key: a new message gives a fresh frozen render (no transition from the previous one) */}
          <ProgressScene
            key={shownAt.current}
            config={config}
            steps={scene.steps}
            deadline={scene.deadline}
            now={scene.now ?? new Date(shownAt.current)}
            title={scene.title}
            frozen={!liveMode}
          />
        </div>
      )}
    </main>
  );
}

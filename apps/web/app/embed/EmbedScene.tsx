"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { EMBED_READY, parseSceneMessage, validateTheme, type Deadline, type SceneMessage, type Step } from "@do-it/scene-core";
import { themes } from "@do-it/themes";
import { ProgressScene } from "@/lib/scene-renderer";
import s from "./embed.module.css";

declare global {
  interface Window {
    ReactNativeWebView?: { postMessage: (message: string) => void };
  }
}

/** Unknown theme ids get `undefined`, which ProgressScene's validation turns into the fallback theme. */
function themeFor(id: string): unknown {
  return Object.prototype.hasOwnProperty.call(themes, id) ? themes[id as keyof typeof themes] : undefined;
}

interface SceneState {
  themeId: string;
  steps: Step[];
  deadline: Deadline;
  title?: string;
  reducedMotion?: boolean;
}

/**
 * Starts empty; the host posts a JSON "scene" message (see parseSceneMessage in @do-it/scene-core).
 * Later messages update the same scene in place, so ticks animate instead of reloading.
 */
export function EmbedScene() {
  const [scene, setScene] = useState<SceneState | null>(null);
  const [now, setNow] = useState<Date>(() => new Date());
  const hostClock = useRef(false);

  useEffect(() => {
    const onMessage = (event: Event) => {
      const msg: SceneMessage | null = parseSceneMessage((event as MessageEvent).data);
      if (!msg) return; // not ours, or malformed: ignore
      setScene((prev) => {
        // Keep object identity when nothing changed, so the renderer doesn't redo work.
        const sameDeadline = prev && prev.deadline.start.getTime() === msg.deadline.start.getTime() && prev.deadline.end.getTime() === msg.deadline.end.getTime();
        const sameSteps = prev && JSON.stringify(prev.steps) === JSON.stringify(msg.steps);
        if (prev && sameDeadline && sameSteps && prev.themeId === msg.themeId && prev.title === msg.title && prev.reducedMotion === msg.reducedMotion) return prev;
        return {
          themeId: msg.themeId,
          steps: sameSteps ? prev!.steps : msg.steps,
          deadline: sameDeadline ? prev!.deadline : msg.deadline,
          title: msg.title,
          reducedMotion: msg.reducedMotion,
        };
      });
      if (msg.now) { hostClock.current = true; setNow(msg.now); }
    };
    // iOS WebViews deliver host messages on window, Android on document.
    window.addEventListener("message", onMessage);
    document.addEventListener("message", onMessage);
    window.ReactNativeWebView?.postMessage(EMBED_READY);
    return () => {
      window.removeEventListener("message", onMessage);
      document.removeEventListener("message", onMessage);
    };
  }, []);

  // If the host never sends a clock, keep time-reactive layers moving with our own (once a minute).
  useEffect(() => {
    const id = setInterval(() => { if (!hostClock.current) setNow(new Date()); }, 60_000);
    return () => clearInterval(id);
  }, []);

  const themeId = scene?.themeId;
  const config = useMemo(() => (themeId === undefined ? undefined : themeFor(themeId)), [themeId]);
  const [vw, vh] = useMemo(() => validateTheme(config).config.meta.viewBox, [config]);

  return (
    <main className={s.stage}>
      {scene && (
        <div className={s.fit} style={{ width: `min(100vw, calc(100vh * ${vw} / ${vh}))` }}>
          <ProgressScene config={config} steps={scene.steps} deadline={scene.deadline} now={now} title={scene.title} reducedMotion={scene.reducedMotion} className={s.scene} />
        </div>
      )}
    </main>
  );
}

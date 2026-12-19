"use client";
/**
 * 16-bit Canvas renderer for themes with `meta.renderer === "pixel-monarch"`.
 * Shadow Monarch dungeon raid: each completed step triggers a 2.4s ARISE extraction
 * that adds a new general to your live fighting shadow army, culminating in a boss-statue
 * shatter and synchronized royal kneel at 100%.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, type PointerEvent } from "react";
import { toPlainText, validateTheme, type Derived, type ThemeConfig } from "@do-it/scene-core";
import {
  MONARCH_H,
  MONARCH_W,
  computeMonarchStatus,
  createMonarchSim,
  stepMonarchSim,
  triggerMonarchArise,
  triggerMonarchFinale,
  triggerMonarchFloorRipple,
  type MonarchSimState,
  type MonarchStatus,
} from "./shadow-monarch-logic";
import { renderShadowMonarchFrame } from "./shadow-monarch-render";
import styles from "./ProgressScene.module.css";

export interface ShadowMonarchSceneProps {
  theme: ThemeConfig;
  derived: Derived;
  className?: string;
  label?: string;
  frozen?: boolean;
  reducedMotion?: boolean;
}

export function ShadowMonarchScene({
  theme,
  derived,
  className,
  label,
  frozen = false,
  reducedMotion = false,
}: ShadowMonarchSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const status = useMemo(() => computeMonarchStatus(derived), [derived]);
  const statusRef = useRef(status);
  statusRef.current = status;

  const simRef = useRef<MonarchSimState | null>(null);
  if (!simRef.current) simRef.current = createMonarchSim(status);

  const prevRef = useRef<{ done: number; progress: number; status: MonarchStatus }>({
    done: derived.doneCount,
    progress: derived.progress,
    status,
  });

  const reducedRef = useRef(reducedMotion || frozen);
  reducedRef.current = reducedMotion || frozen;

  useEffect(() => {
    const sim = simRef.current!;
    const prev = prevRef.current;
    const completedStep = derived.doneCount > prev.done || derived.progress > prev.progress + 0.001;

    if (frozen || reducedMotion) {
      sim.progressVis = status.progress;
      sim.statueShattered = status.tier === "complete";
      sim.gateShattered = status.tier === "complete";
      stepMonarchSim(sim, status, 0.016);
    } else if (completedStep) {
      triggerMonarchArise(sim, prev.status, status);
    } else if (status.tier === "complete" && prev.status.tier !== "complete") {
      triggerMonarchFinale(sim);
    }

    prevRef.current = { done: derived.doneCount, progress: derived.progress, status };

    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) {
      renderShadowMonarchFrame(ctx, sim, status, { reducedMotion: reducedRef.current });
    }
  }, [derived.doneCount, derived.progress, status, frozen, reducedMotion]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const sim = simRef.current!;
    if (frozen) {
      sim.progressVis = statusRef.current.progress;
      sim.statueShattered = statusRef.current.tier === "complete";
      sim.gateShattered = statusRef.current.tier === "complete";
      stepMonarchSim(sim, statusRef.current, 0.02);
      renderShadowMonarchFrame(ctx, sim, statusRef.current, { reducedMotion: true });
      return;
    }

    renderShadowMonarchFrame(ctx, sim, statusRef.current, { reducedMotion: reducedRef.current });

    let rafId = 0;
    let lastTs = typeof performance !== "undefined" ? performance.now() : 0;
    let mounted = true;

    const tick = (nowTs: number) => {
      if (!mounted) return;
      const dt = Math.max(0, Math.min(0.05, (nowTs - lastTs) / 1000));
      lastTs = nowTs;
      if (!reducedRef.current) {
        stepMonarchSim(simRef.current!, statusRef.current, dt);
      }
      renderShadowMonarchFrame(ctx, simRef.current!, statusRef.current, { reducedMotion: reducedRef.current });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      mounted = false;
      cancelAnimationFrame(rafId);
    };
  }, [frozen, theme]);

  const onPointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (reducedRef.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = ((e.clientX - rect.left) / rect.width) * MONARCH_W;
    const y = ((e.clientY - rect.top) / rect.height) * MONARCH_H;
    triggerMonarchFloorRipple(simRef.current!, x, y);
  };

  const [vw, vh] = theme.meta.viewBox ?? validateTheme(undefined).config.meta.viewBox;
  const pct = Math.round(derived.progress * 100);
  const name = toPlainText(label ?? theme.meta.name, 80);

  return (
    <div
      className={[styles.scene, className].filter(Boolean).join(" ")}
      style={{ aspectRatio: `${vw} / ${vh}`, background: "#07070e" }}
      role="group"
      aria-label={`${name} progress scene`}
    >
      <div
        className={styles.srOnly}
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={`${derived.doneCount} of ${derived.total} steps complete (${pct}%)`}
        aria-label={`${name} progress`}
      />
      <canvas
        ref={canvasRef}
        data-pixel-scene="true"
        width={MONARCH_W}
        height={MONARCH_H}
        className={styles.pixelCanvas}
        onPointerDown={onPointerDown}
      />
    </div>
  );
}

"use client";
/**
 * 16-bit Canvas renderer for themes with `meta.renderer === "pixel-zoro"`.
 * Zoro sleeps at 0%, wakes up when the first step completes, and escalates through
 * pushups, 2-ton lifts, 4-ton Haki overdrive (with bandana), and Santoryu victory.
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { toPlainText, validateTheme, type Derived, type ThemeConfig } from "@do-it/scene-core";
import {
  ZORO_H,
  ZORO_W,
  computeZoroStatus,
  createZoroSim,
  stepZoroSim,
  triggerZoroComplete,
  triggerZoroPowerUp,
  type ZoroSimState,
  type ZoroTier,
} from "./zoro-workout-logic";
import { renderZoroWorkoutFrame } from "./zoro-workout-render";
import styles from "./ProgressScene.module.css";

export interface ZoroWorkoutSceneProps {
  theme: ThemeConfig;
  derived: Derived;
  className?: string;
  label?: string;
  frozen?: boolean;
  reducedMotion?: boolean;
}

export function ZoroWorkoutScene({
  theme,
  derived,
  className,
  label,
  frozen = false,
  reducedMotion = false,
}: ZoroWorkoutSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const status = useMemo(() => computeZoroStatus(derived), [derived]);
  const statusRef = useRef(status);
  statusRef.current = status;

  const simRef = useRef<ZoroSimState | null>(null);
  if (!simRef.current) simRef.current = createZoroSim(status);

  const prevState = useRef<{ done: number; progress: number; tier: ZoroTier }>({
    done: derived.doneCount,
    progress: derived.progress,
    tier: status.tier,
  });

  const reducedRef = useRef(reducedMotion || frozen);
  reducedRef.current = reducedMotion || frozen;

  useEffect(() => {
    const sim = simRef.current!;
    const prev = prevState.current;
    const completedStep = derived.doneCount > prev.done || derived.progress > prev.progress + 0.001;

    if (frozen || reducedMotion) {
      sim.intensityVis = status.intensity;
      stepZoroSim(sim, status, 0.016);
    } else if (completedStep) {
      triggerZoroPowerUp(sim, prev.tier, status);
    } else if (status.tier === "complete" && prev.tier !== "complete") {
      triggerZoroComplete(sim);
    }

    prevState.current = { done: derived.doneCount, progress: derived.progress, tier: status.tier };

    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) {
      renderZoroWorkoutFrame(ctx, sim, status, { reducedMotion: reducedRef.current });
    }
  }, [derived.doneCount, derived.progress, status, frozen, reducedMotion]);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const sim = simRef.current!;
    if (frozen) {
      if (statusRef.current.tier !== "sleeping" && statusRef.current.tier !== "complete" && statusRef.current.tier !== "overdue") {
        sim.repPhase = 1.6;
      }
      stepZoroSim(sim, statusRef.current, 0.02);
      renderZoroWorkoutFrame(ctx, sim, statusRef.current, { reducedMotion: true });
      return;
    }

    renderZoroWorkoutFrame(ctx, sim, statusRef.current, { reducedMotion: reducedRef.current });

    let rafId = 0;
    let lastTs = typeof performance !== "undefined" ? performance.now() : 0;
    let mounted = true;

    const tick = (nowTs: number) => {
      if (!mounted) return;
      const dt = Math.max(0, Math.min(0.05, (nowTs - lastTs) / 1000));
      lastTs = nowTs;
      if (!reducedRef.current) {
        stepZoroSim(simRef.current!, statusRef.current, dt);
      }
      renderZoroWorkoutFrame(ctx, simRef.current!, statusRef.current, { reducedMotion: reducedRef.current });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      mounted = false;
      cancelAnimationFrame(rafId);
    };
  }, [frozen, theme]);

  const [vw, vh] = theme.meta.viewBox ?? validateTheme(undefined).config.meta.viewBox;
  const pct = Math.round(derived.progress * 100);
  const name = toPlainText(label ?? theme.meta.name, 80);

  return (
    <div
      className={[styles.scene, className].filter(Boolean).join(" ")}
      style={{ aspectRatio: `${vw} / ${vh}`, background: "#121a21" }}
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
        width={ZORO_W}
        height={ZORO_H}
        className={styles.pixelCanvas}
      />
    </div>
  );
}

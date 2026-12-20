"use client";
/**
 * 16-bit Canvas renderer for themes with `meta.renderer === "pixel-lofi"`.
 * Lo-Fi Cat Desk body-doubling scene: an orange tabby naps on your closed notebook on a rainy night,
 * wakes when your amber lamp clicks on, keeps you company as pages stack and plants sprout,
 * and celebrates with a golden sunrise at 100%. Tap Mochi to pet her or tap the boombox!
 */
import { useEffect, useLayoutEffect, useMemo, useRef, type PointerEvent } from "react";
import { toPlainText, validateTheme, type Derived, type ThemeConfig } from "@do-it/scene-core";
import {
  LOFI_H,
  LOFI_W,
  computeLofiStatus,
  createLofiSim,
  stepLofiSim,
  triggerLofiFinale,
  triggerLofiStepComplete,
  triggerLofiTap,
  type LofiSimState,
  type LofiStatus,
} from "./lofi-desk-logic";
import { renderLofiDeskFrame } from "./lofi-desk-render";
import styles from "./ProgressScene.module.css";

export interface LofiDeskSceneProps {
  theme: ThemeConfig;
  derived: Derived;
  className?: string;
  label?: string;
  frozen?: boolean;
  reducedMotion?: boolean;
}

export function LofiDeskScene({
  theme,
  derived,
  className,
  label,
  frozen = false,
  reducedMotion = false,
}: LofiDeskSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const status = useMemo(() => computeLofiStatus(derived), [derived]);
  const statusRef = useRef(status);
  statusRef.current = status;

  const simRef = useRef<LofiSimState | null>(null);
  if (!simRef.current) simRef.current = createLofiSim(status);

  const prevRef = useRef<{ done: number; progress: number; status: LofiStatus }>({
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
      stepLofiSim(sim, status, 0.016);
    } else if (completedStep) {
      triggerLofiStepComplete(sim, prev.status, status);
    } else if (status.stage === "golden-sunrise" && prev.status.stage !== "golden-sunrise") {
      triggerLofiFinale(sim);
    }

    prevRef.current = { done: derived.doneCount, progress: derived.progress, status };

    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) {
      renderLofiDeskFrame(ctx, sim, status, { reducedMotion: reducedRef.current });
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
      stepLofiSim(sim, statusRef.current, 0.02);
      renderLofiDeskFrame(ctx, sim, statusRef.current, { reducedMotion: true });
      return;
    }

    renderLofiDeskFrame(ctx, sim, statusRef.current, { reducedMotion: reducedRef.current });

    let rafId = 0;
    let lastTs = typeof performance !== "undefined" ? performance.now() : 0;
    let mounted = true;

    const tick = (nowTs: number) => {
      if (!mounted) return;
      const dt = Math.max(0, Math.min(0.05, (nowTs - lastTs) / 1000));
      lastTs = nowTs;
      if (!reducedRef.current) {
        stepLofiSim(simRef.current!, statusRef.current, dt);
      }
      renderLofiDeskFrame(ctx, simRef.current!, statusRef.current, { reducedMotion: reducedRef.current });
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
    const x = ((e.clientX - rect.left) / rect.width) * LOFI_W;
    const y = ((e.clientY - rect.top) / rect.height) * LOFI_H;
    triggerLofiTap(simRef.current!, statusRef.current, x, y);
  };

  const [vw, vh] = theme.meta.viewBox ?? validateTheme(undefined).config.meta.viewBox;
  const pct = Math.round(derived.progress * 100);
  const name = toPlainText(label ?? theme.meta.name, 80);

  return (
    <div
      className={[styles.scene, className].filter(Boolean).join(" ")}
      style={{ aspectRatio: `${vw} / ${vh}`, background: "#0b1021" }}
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
        width={LOFI_W}
        height={LOFI_H}
        className={styles.pixelCanvas}
        onPointerDown={onPointerDown}
      />
    </div>
  );
}

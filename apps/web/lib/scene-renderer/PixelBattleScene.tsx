"use client";
/**
 * 16-bit Canvas battle renderer for themes with `meta.renderer === "pixel-battle"`.
 * Drives continuous dominance-based combat, Rasengan step finishers, Pain deadline pressure,
 * speech bubbles above Naruto, and Victory/Defeat final blows at 60fps.
 */
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { toPlainText, validateTheme, type Derived, type ThemeConfig } from "@do-it/scene-core";
import {
  BATTLE_H,
  BATTLE_W,
  computeBattleHealth,
  createBattleSim,
  stepBattleSim,
  triggerFinalBlow,
  triggerStepHit,
  triggerUndoCounter,
  type BattleOutcome,
  type BattleSimState,
} from "./pixel-battle-logic";
import { renderPixelBattleFrame } from "./pixel-battle-render";
import styles from "./ProgressScene.module.css";

export interface PixelBattleSceneProps {
  theme: ThemeConfig;
  derived: Derived;
  className?: string;
  label?: string;
  frozen?: boolean;
  reducedMotion?: boolean;
}

export function PixelBattleScene({
  theme,
  derived,
  className,
  label,
  frozen = false,
  reducedMotion = false,
}: PixelBattleSceneProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const health = useMemo(() => computeBattleHealth(derived), [derived]);
  const healthRef = useRef(health);
  healthRef.current = health;

  const simRef = useRef<BattleSimState | null>(null);
  if (!simRef.current) simRef.current = createBattleSim(health);

  const prevProgress = useRef<{ done: number; progress: number; outcome: BattleOutcome }>({
    done: derived.doneCount,
    progress: derived.progress,
    outcome: health.outcome,
  });

  const reducedRef = useRef(reducedMotion || frozen);
  reducedRef.current = reducedMotion || frozen;

  // Detect step completion / undo / victory / defeat transitions to fire special moves!
  useEffect(() => {
    const sim = simRef.current!;
    const prev = prevProgress.current;
    const completedStep = derived.doneCount > prev.done || derived.progress > prev.progress + 0.001;
    const undoneStep = derived.doneCount < prev.done || derived.progress < prev.progress - 0.001;
    const outcomeChanged = health.outcome !== prev.outcome && health.outcome !== "ongoing";

    if (frozen || reducedMotion) {
      if (completedStep || outcomeChanged) {
        sim.painHpVis = health.painHp;
        sim.narutoHpVis = health.narutoHp;
      }
      if (health.outcome !== "ongoing") {
        sim.mode = health.outcome === "naruto-wins" ? "naruto-victory-loop" : "pain-victory-loop";
        stepBattleSim(sim, health, 0.016);
      }
    } else if (completedStep) {
      if (health.outcome === "naruto-wins") {
        triggerFinalBlow(sim, "naruto-wins");
      } else {
        const delta = Math.max(8, Math.round((derived.progress - prev.progress) * 100));
        triggerStepHit(sim, delta);
      }
    } else if (undoneStep) {
      triggerUndoCounter(sim);
    } else if (outcomeChanged) {
      triggerFinalBlow(sim, health.outcome as Exclude<BattleOutcome, "ongoing">);
    }

    prevProgress.current = {
      done: derived.doneCount,
      progress: derived.progress,
      outcome: health.outcome,
    };

    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) {
      renderPixelBattleFrame(ctx, sim, health, { reducedMotion: reducedRef.current });
    }
  }, [derived.doneCount, derived.progress, health, frozen, reducedMotion]);

  // Initial synchronous draw + 60fps animation loop (stopped cleanly when frozen)
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const sim = simRef.current!;
    if (frozen) {
      // Advance briefly onto an iconic clash pose if ongoing, or clean victory loop if ended
      if (healthRef.current.outcome === "ongoing") {
        sim.mode = "exchange";
        sim.modeTime = 1.42; // Crisp clash impact preview
        stepBattleSim(sim, healthRef.current, 0.02);
      }
      renderPixelBattleFrame(ctx, sim, healthRef.current, { reducedMotion: true });
      return;
    }

    renderPixelBattleFrame(ctx, sim, healthRef.current, { reducedMotion: reducedRef.current });

    let rafId = 0;
    let lastTs = typeof performance !== "undefined" ? performance.now() : 0;
    let mounted = true;

    const tick = (nowTs: number) => {
      if (!mounted) return;
      const dt = Math.max(0, Math.min(0.05, (nowTs - lastTs) / 1000));
      lastTs = nowTs;
      const curSim = simRef.current!;
      const curHealth = healthRef.current;
      if (!reducedRef.current) {
        stepBattleSim(curSim, curHealth, dt);
      }
      renderPixelBattleFrame(ctx, curSim, curHealth, { reducedMotion: reducedRef.current });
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
      style={{ aspectRatio: `${vw} / ${vh}`, background: "#12101d" }}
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
        width={BATTLE_W}
        height={BATTLE_H}
        className={styles.pixelCanvas}
      />
    </div>
  );
}

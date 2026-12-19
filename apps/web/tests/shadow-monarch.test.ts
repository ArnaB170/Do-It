import { describe, expect, it } from "vitest";
import {
  computeMonarchStatus,
  createMonarchSim,
  monarchSystemMessage,
  stepMonarchSim,
  triggerMonarchArise,
  triggerMonarchFinale,
  triggerMonarchFloorRipple,
  triggerMonarchWake,
} from "../lib/scene-renderer/shadow-monarch-logic";
import { renderShadowMonarchFrame } from "../lib/scene-renderer/shadow-monarch-render";
import { validateShadowMonarchSprites } from "../lib/scene-renderer/shadow-monarch-sprites";

function makeMockCanvasCtx(): CanvasRenderingContext2D {
  const noop = () => {};
  return {
    imageSmoothingEnabled: false,
    fillStyle: "#000000",
    globalAlpha: 1,
    save: noop,
    restore: noop,
    translate: noop,
    beginPath: noop,
    rect: noop,
    clip: noop,
    fillRect: noop,
  } as unknown as CanvasRenderingContext2D;
}

describe("Shadow Monarch sprite matrices", () => {
  it("validates row counts, widths, and palette keys for every pose and portrait", () => {
    expect(validateShadowMonarchSprites()).toEqual([]);
  });
});

describe("Shadow Monarch squad scaling, ranks, and Red Gate penalty zone", () => {
  it("scales unlocked generals 0..5 across 5+ step tasks and awards sovereign tiers on steps 6+", () => {
    const s0 = computeMonarchStatus({ progress: 0, timeUsed: 0.1, pace: -0.1, finale: false, doneCount: 0, total: 6 });
    expect(s0.tier).toBe("dormant");
    expect(s0.rank).toBe("E");
    expect(s0.unlockedGenerals).toBe(0);
    expect(s0.redGate).toBe(false);

    const s1 = computeMonarchStatus({ progress: 1 / 6, timeUsed: 0.1, pace: 0.06, finale: false, doneCount: 1, total: 6 });
    expect(s1.rank).toBe("C");
    expect(s1.unlockedGenerals).toBe(1);

    const s2 = computeMonarchStatus({ progress: 2 / 6, timeUsed: 0.2, pace: 0.13, finale: false, doneCount: 2, total: 6 });
    expect(s2.rank).toBe("B");
    expect(s2.unlockedGenerals).toBe(2);

    const s3 = computeMonarchStatus({ progress: 3 / 6, timeUsed: 0.3, pace: 0.2, finale: false, doneCount: 3, total: 6 });
    expect(s3.rank).toBe("A");
    expect(s3.unlockedGenerals).toBe(3);

    const s4 = computeMonarchStatus({ progress: 4 / 6, timeUsed: 0.4, pace: 0.26, finale: false, doneCount: 4, total: 6 });
    expect(s4.rank).toBe("S");
    expect(s4.unlockedGenerals).toBe(4);

    const s5 = computeMonarchStatus({ progress: 5 / 6, timeUsed: 0.5, pace: 0.33, finale: false, doneCount: 5, total: 6 });
    expect(s5.rank).toBe("MONARCH");
    expect(s5.unlockedGenerals).toBe(5);
    expect(s5.sovereignTier).toBe(0);

    const s7 = computeMonarchStatus({ progress: 7 / 8, timeUsed: 0.5, pace: 0.37, finale: false, doneCount: 7, total: 8 });
    expect(s7.unlockedGenerals).toBe(5);
    expect(s7.sovereignTier).toBe(2);
  });

  it("scales proportionally for short 2-3 step tasks and completes at 5 generals", () => {
    const short1 = computeMonarchStatus({ progress: 1 / 3, timeUsed: 0.1, pace: 0.23, finale: false, doneCount: 1, total: 3 });
    expect(short1.unlockedGenerals).toBe(2);

    const short2 = computeMonarchStatus({ progress: 2 / 3, timeUsed: 0.2, pace: 0.46, finale: false, doneCount: 2, total: 3 });
    expect(short2.unlockedGenerals).toBe(3);

    const done = computeMonarchStatus({ progress: 1, timeUsed: 0.4, pace: 0.6, finale: true, doneCount: 3, total: 3 });
    expect(done.tier).toBe("complete");
    expect(done.rank).toBe("MONARCH");
    expect(done.unlockedGenerals).toBe(5);
    expect(done.redGate).toBe(false);
  });

  it("activates Red Gate penalty zone when behind pace (< -0.15), near deadline (>= 0.85), or overdue", () => {
    const behind = computeMonarchStatus({ progress: 0.2, timeUsed: 0.45, pace: -0.25, finale: false, doneCount: 1, total: 5 });
    expect(behind.redGate).toBe(true);
    expect(monarchSystemMessage(behind)).toBe("[! PENALTY ZONE !]");

    const nearEnd = computeMonarchStatus({ progress: 0.8, timeUsed: 0.86, pace: -0.06, finale: false, doneCount: 4, total: 5 });
    expect(nearEnd.redGate).toBe(true);

    const overdue = computeMonarchStatus({ progress: 0.4, timeUsed: 1, pace: -0.6, finale: false, doneCount: 2, total: 5 });
    expect(overdue.tier).toBe("overdue");
    expect(overdue.redGate).toBe(true);
  });
});

describe("Shadow Monarch ARISE cutscene, statue shatter finale & render smoke test", () => {
  it("runs the 2.4s ARISE extraction cutscene and shatters Boss Statue into 45+ shards at 100%", () => {
    const prev = computeMonarchStatus({ progress: 0.2, timeUsed: 0.2, pace: 0, finale: false, doneCount: 1, total: 5 });
    const next = computeMonarchStatus({ progress: 0.4, timeUsed: 0.2, pace: 0.2, finale: false, doneCount: 2, total: 5 });
    const sim = createMonarchSim(prev);

    triggerMonarchArise(sim, prev, next);
    expect(sim.ariseTimer).toBe(2.4);
    expect(sim.afterimages.length).toBe(4);
    expect(sim.hitStopTimer).toBeGreaterThan(0);

    // Advance past hit-stop into Beat 2 & Beat 3 lightning pillar
    let sawPillar = false;
    for (let i = 0; i < 90; i++) {
      stepMonarchSim(sim, next, 0.02);
      if (sim.pillarTimer > 0) sawPillar = true;
    }
    expect(sawPillar).toBe(true);

    const complete = computeMonarchStatus({ progress: 1, timeUsed: 0.5, pace: 0.5, finale: true, doneCount: 5, total: 5 });
    triggerMonarchFinale(sim);
    expect(sim.statueShattered).toBe(false);
    for (let i = 0; i < 80; i++) stepMonarchSim(sim, complete, 0.02);
    expect(sim.statueShattered).toBe(true);
    expect(sim.gateShattered).toBe(true);
    expect(sim.shards.length).toBeGreaterThanOrEqual(45);
  });

  it("renders cleanly on a mock 2D canvas in both normal and reducedMotion modes", () => {
    const ctx = makeMockCanvasCtx();
    const raid = computeMonarchStatus({ progress: 0.8, timeUsed: 0.5, pace: 0.3, finale: false, doneCount: 4, total: 5 });
    const sim = createMonarchSim(raid);
    triggerMonarchWake(sim);
    triggerMonarchFloorRipple(sim, 120, 178);
    expect(() => renderShadowMonarchFrame(ctx, sim, raid, { reducedMotion: false })).not.toThrow();
    expect(() => renderShadowMonarchFrame(ctx, sim, raid, { reducedMotion: true })).not.toThrow();

    const complete = computeMonarchStatus({ progress: 1, timeUsed: 0.6, pace: 0.4, finale: true, doneCount: 5, total: 5 });
    expect(() => renderShadowMonarchFrame(ctx, sim, complete, { reducedMotion: false })).not.toThrow();
  });
});

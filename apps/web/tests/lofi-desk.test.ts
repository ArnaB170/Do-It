import { describe, expect, it } from "vitest";
import type { Derived } from "@do-it/scene-core";
import {
  LOFI_BOOMBOX_RECT,
  LOFI_H,
  LOFI_W,
  computeLofiStatus,
  createLofiSim,
  getMochiPosition,
  stepLofiSim,
  triggerLofiFinale,
  triggerLofiStepComplete,
  triggerLofiTap,
} from "../lib/scene-renderer/lofi-desk-logic";
import { renderLofiDeskFrame, renderLofiSeamlessLoopFrame } from "../lib/scene-renderer/lofi-desk-render";
import { validateLofiDeskSprites } from "../lib/scene-renderer/lofi-desk-sprites";

function makeDerived(
  progress: number,
  timeUsed: number,
  pace: number,
  finale: boolean,
  doneCount: number,
  total: number,
): Derived {
  return {
    progress,
    timeUsed,
    pace,
    finale,
    doneCount,
    total,
    stepDone: {},
    steps: [],
  };
}

function makeMockCtx() {
  let rects = 0;
  const ctx = {
    imageSmoothingEnabled: true,
    fillStyle: "",
    globalAlpha: 1,
    save: () => {},
    restore: () => {},
    translate: () => {},
    fillRect: () => {
      rects++;
    },
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, getRects: () => rects };
}

describe("Lo-Fi Cat Desk theme", () => {
  it("passes sprite dimension and palette validation", () => {
    expect(validateLofiDeskSprites()).toEqual([]);
  });

  it("maps progress and overdue states cleanly across all 6 stages", () => {
    const s0 = computeLofiStatus(makeDerived(0, 0.1, -0.1, false, 0, 5));
    expect(s0.stage).toBe("rain-off");
    expect(s0.lampOn).toBe(false);
    expect(s0.plantStage).toBe(0);
    expect(s0.whisper).toBe("Mochi is saving your spot...");

    const sim0 = createLofiSim(s0);
    expect(getMochiPosition(sim0, s0)).toEqual({ x: 162, y: 156 }); // curled on closed notebook

    const s20 = computeLofiStatus(makeDerived(0.2, 0.2, 0, false, 1, 5));
    expect(s20.stage).toBe("cozy-rain");
    expect(s20.lampOn).toBe(true);
    expect(s20.plantStage).toBe(1);

    const s50 = computeLofiStatus(makeDerived(0.5, 0.4, 0.1, false, 2, 4));
    expect(s50.stage).toBe("clearing-moon");
    expect(s50.plantStage).toBe(2);

    const s80 = computeLofiStatus(makeDerived(0.8, 0.5, 0.3, false, 4, 5));
    expect(s80.stage).toBe("starry-predawn");
    expect(s80.plantStage).toBe(3);

    const s100 = computeLofiStatus(makeDerived(1, 0.7, 0.3, true, 5, 5));
    expect(s100.stage).toBe("golden-sunrise");
    expect(s100.plantStage).toBe(4);
    expect(s100.lampOn).toBe(false);
    expect(getMochiPosition(sim0, s100)).toEqual({ x: 58, y: 132 }); // sunny windowsill

    const late = computeLofiStatus(makeDerived(0.4, 1.15, -0.75, false, 2, 5));
    expect(late.stage).toBe("late-vigil");
    expect(late.lampOn).toBe(true);
    expect(late.whisper).toBe("3 AM vigil. Still here with you.");
  });

  it("scales candle height inversely with timeUsed and comforts when behind pace", () => {
    const fresh = computeLofiStatus(makeDerived(0.2, 0.1, 0.1, false, 1, 5));
    const low = computeLofiStatus(makeDerived(0.2, 0.85, -0.65, false, 1, 5));
    const clamped = computeLofiStatus(makeDerived(0.2, 1.4, -1.2, false, 1, 5));

    expect(fresh.candleLevel).toBeCloseTo(0.9, 3);
    expect(low.candleLevel).toBeCloseTo(0.15, 3);
    expect(clamped.candleLevel).toBe(0.08);
    expect(low.behindPace).toBe(true);
    expect(low.whisper).toBe("One tiny step is enough.");
    expect(fresh.behindPace).toBe(false);
  });

  it("triggers Step 1 lamp-on click and Mochi wake stretch", () => {
    const prev = computeLofiStatus(makeDerived(0, 0.1, -0.1, false, 0, 4));
    const next = computeLofiStatus(makeDerived(0.25, 0.2, 0.05, false, 1, 4));
    const sim = createLofiSim(prev);
    triggerLofiStepComplete(sim, prev, next);

    expect(sim.lampFlashTimer).toBeGreaterThan(0);
    expect(sim.catAction).toBe("wakeStretch");
    expect(sim.pageTurnTimer).toBeGreaterThan(0);
    expect(sim.popups.some((p) => p.text === "mrrp?")).toBe(true);
    expect(sim.popups.some((p) => p.text === "LO-FI ON")).toBe(true);
  });

  it("handles interactive petting of Mochi and tapping the boombox", () => {
    const status = computeLofiStatus(makeDerived(0.5, 0.35, 0.15, false, 2, 4));
    const sim = createLofiSim(status);
    const mochi = getMochiPosition(sim, status);

    expect(triggerLofiTap(sim, status, 5, 5)).toBeNull();

    const hitCat = triggerLofiTap(sim, status, mochi.x, mochi.y - 10);
    expect(hitCat).toBe("cat");
    expect(sim.petTimer).toBeGreaterThan(0);
    expect(sim.particles.some((pt) => pt.kind === "heart")).toBe(true);
    expect(sim.popups.some((p) => p.text === "purrr~")).toBe(true);

    const prevPal = sim.eqPaletteIndex;
    const hitBox = triggerLofiTap(sim, status, LOFI_BOOMBOX_RECT.x + 12, LOFI_BOOMBOX_RECT.y + 10);
    expect(hitBox).toBe("boombox");
    expect(sim.eqPaletteIndex).toBe((prevPal + 1) % 4);
    expect(sim.particles.filter((pt) => pt.kind === "note").length).toBe(4);
  });

  it("smoke-renders cleanly in both normal and reducedMotion modes", () => {
    expect(LOFI_W).toBe(300);
    expect(LOFI_H).toBe(200);
    const status = computeLofiStatus(makeDerived(1, 0.7, 0.3, true, 5, 5));
    const sim = createLofiSim(status);
    triggerLofiFinale(sim);
    stepLofiSim(sim, status, 0.03);

    const m1 = makeMockCtx();
    renderLofiDeskFrame(m1.ctx, sim, status, { reducedMotion: false });
    expect(m1.getRects()).toBeGreaterThan(200);

    const m2 = makeMockCtx();
    renderLofiDeskFrame(m2.ctx, sim, status, { reducedMotion: true });
    expect(m2.getRects()).toBeGreaterThan(200);
  });

  it("renders a deterministic seamless 16-frame loop across all 6 stages", () => {
    const capture = (status: ReturnType<typeof computeLofiStatus>, phase: number) => {
      const ops: string[] = [];
      const ctx = {
        imageSmoothingEnabled: true,
        fillStyle: "",
        globalAlpha: 1,
        save: () => {},
        restore: () => {},
        translate: () => {},
        fillRect: (x: number, y: number, w: number, h: number) => {
          ops.push(`${ctx.fillStyle}|${ctx.globalAlpha}|${x},${y},${w},${h}`);
        },
      };
      renderLofiSeamlessLoopFrame(ctx as unknown as CanvasRenderingContext2D, status, phase);
      return ops;
    };

    const cases = [
      makeDerived(0, 0.1, -0.1, false, 0, 5),
      makeDerived(0.2, 0.2, 0, false, 1, 5),
      makeDerived(0.5, 0.4, 0.1, false, 2, 4),
      makeDerived(0.8, 0.5, 0.3, false, 4, 5),
      makeDerived(1, 0.7, 0.3, true, 5, 5),
      makeDerived(0.4, 1.15, -0.75, false, 2, 5),
    ];

    for (const d of cases) {
      const status = computeLofiStatus(d);
      const p0 = capture(status, 0);
      const p1 = capture(status, 1);
      expect(p0.length).toBeGreaterThan(200);
      expect(p0).toEqual(p1); // exact seamless wrap between end and start of loop
      const mid = capture(status, 0.5);
      expect(mid.length).toBeGreaterThan(200);
      for (let i = 1; i < 16; i++) {
        expect(capture(status, i / 16).length).toBeGreaterThan(200);
      }
    }
  });
});

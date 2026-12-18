import { describe, expect, it } from "vitest";
import {
  computeZoroStatus,
  createZoroSim,
  stepZoroSim,
  triggerZoroPowerUp,
  zoroSpeechText,
} from "../lib/scene-renderer/zoro-workout-logic";
import { validateZoroSprites } from "../lib/scene-renderer/zoro-workout-sprites";

describe("Zoro's Workout sprite matrices", () => {
  it("has consistent dimensions and valid palette keys for every pose and portrait", () => {
    expect(validateZoroSprites()).toEqual([]);
  });
});

describe("Zoro's Workout tiers & escalation", () => {
  it("maps progress across sleeping, warmup, heavy, overdrive, complete, and overdue", () => {
    const sleep = computeZoroStatus({ progress: 0, timeUsed: 0.1, finale: false });
    expect(sleep.tier).toBe("sleeping");
    expect(sleep.bandanaOn).toBe(false);
    expect(zoroSpeechText(sleep)).toContain("The more you complete, the harder I work");

    const warmup = computeZoroStatus({ progress: 0.2, timeUsed: 0.2, finale: false });
    expect(warmup.tier).toBe("warmup");
    expect(warmup.weightLabel).toBe("500 KG");

    const heavy = computeZoroStatus({ progress: 0.5, timeUsed: 0.4, finale: false });
    expect(heavy.tier).toBe("heavy");
    expect(heavy.weightLabel).toBe("2 TON");
    expect(heavy.bandanaOn).toBe(false);

    const overdrive = computeZoroStatus({ progress: 0.8, timeUsed: 0.5, finale: false });
    expect(overdrive.tier).toBe("overdrive");
    expect(overdrive.weightLabel).toBe("4 TON");
    expect(overdrive.bandanaOn).toBe(true);

    const complete = computeZoroStatus({ progress: 1, timeUsed: 0.6, finale: true });
    expect(complete.tier).toBe("complete");
    expect(complete.bandanaOn).toBe(true);

    const overdue = computeZoroStatus({ progress: 0.4, timeUsed: 1, finale: false });
    expect(overdue.tier).toBe("overdue");
  });

  it("triggers wake-up burst when moving from sleep to training and Santoryu on finale", () => {
    const sleep = computeZoroStatus({ progress: 0, timeUsed: 0.1, finale: false });
    const sim = createZoroSim(sleep);

    const warmup = computeZoroStatus({ progress: 0.25, timeUsed: 0.1, finale: false });
    triggerZoroPowerUp(sim, sleep.tier, warmup);
    expect(sim.wakeBurstTimer).toBeGreaterThan(0);
    expect(sim.popups[0]?.text).toBe("WAKE UP!");

    stepZoroSim(sim, warmup, 0.02);
    expect(sim.pose === "pushup0" || sim.pose === "pushup1").toBe(true);

    const complete = computeZoroStatus({ progress: 1, timeUsed: 0.4, finale: true });
    triggerZoroPowerUp(sim, warmup.tier, complete);
    expect(sim.slashTimer).toBeGreaterThan(0);
    stepZoroSim(sim, complete, 0.02);
    expect(sim.pose).toBe("victory");
  });
});

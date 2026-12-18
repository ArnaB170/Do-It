import { describe, expect, it } from "vitest";
import {
  battleSpeechText,
  computeBattleHealth,
  createBattleSim,
  stepBattleSim,
  triggerFinalBlow,
  triggerStepHit,
  triggerUndoCounter,
} from "../lib/scene-renderer/pixel-battle-logic";
import { validateAllSprites } from "../lib/scene-renderer/pixel-battle-sprites";

describe("Naruto vs Pain sprite matrices", () => {
  it("has consistent dimensions and valid palette keys for every pose and portrait", () => {
    expect(validateAllSprites()).toEqual([]);
  });
});

describe("Naruto vs Pain battle math & choreography", () => {
  it("makes Pain dominant and drains Naruto HP when time outpaces progress", () => {
    const h = computeBattleHealth({ progress: 0.2, timeUsed: 0.75, pace: -0.55, finale: false });
    expect(h.painHp).toBe(80);
    expect(h.narutoHp).toBe(25);
    expect(h.dominant).toBe("pain");
    expect(h.outcome).toBe("ongoing");
    expect(battleSpeechText(h)).toBe("Complete the task and help me win!");
  });

  it("makes Naruto dominant when progress meets or exceeds elapsed time", () => {
    const h = computeBattleHealth({ progress: 0.7, timeUsed: 0.4, pace: 0.3, finale: false });
    expect(h.painHp).toBe(30);
    expect(h.narutoHp).toBe(60);
    expect(h.dominant).toBe("naruto");
    expect(h.outcome).toBe("ongoing");
    expect(battleSpeechText(h)).toBe("Yeahhh! Let's keep this pace and finish the task!");
  });

  it("handles task victory and deadline failure outcomes and messages", () => {
    const win = computeBattleHealth({ progress: 1, timeUsed: 0.5, pace: 0.5, finale: true });
    expect(win.painHp).toBe(0);
    expect(win.narutoHp).toBeGreaterThanOrEqual(20);
    expect(win.outcome).toBe("naruto-wins");
    expect(battleSpeechText(win)).toContain("beat Pain");

    const loss = computeBattleHealth({ progress: 0.5, timeUsed: 1, pace: -0.5, finale: false });
    expect(loss.narutoHp).toBe(0);
    expect(loss.painHp).toBeGreaterThanOrEqual(15);
    expect(loss.outcome).toBe("pain-wins");
    expect(battleSpeechText(loss)).toContain("Reset the deadline");
  });

  it("triggers Rasengan strike on step completion and transitions to victory final blow", () => {
    const ongoing = computeBattleHealth({ progress: 0.5, timeUsed: 0.4, pace: 0.1, finale: false });
    const sim = createBattleSim(ongoing);

    triggerStepHit(sim, 25);
    expect(sim.mode).toBe("naruto-special");
    expect(sim.popups[0]?.text).toContain("RASENGAN");

    let sawFlash = false;
    for (let i = 0; i < 40; i++) {
      stepBattleSim(sim, ongoing, 0.02);
      if (sim.painFlash > 0) sawFlash = true;
    }
    expect(sawFlash).toBe(true);
    expect(sim.painPose).toBe("hurt");

    triggerUndoCounter(sim);
    expect(sim.mode).toBe("pain-counter");

    const win = computeBattleHealth({ progress: 1, timeUsed: 0.5, pace: 0.5, finale: true });
    triggerFinalBlow(sim, "naruto-wins");
    expect(sim.mode).toBe("naruto-finale");
    for (let i = 0; i < 120; i++) stepBattleSim(sim, win, 0.02);
    expect(sim.mode).toBe("naruto-victory-loop");
  });
});

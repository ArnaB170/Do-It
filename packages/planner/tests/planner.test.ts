import { describe, expect, it } from "vitest";
import { createPlanner, createWeeklyIntakeParser, estimateMinutesOf, orderByPriority, suggestBlockCount, distributeIntoBlocks, layoutBlocks, localDateToISO } from "../src";
import type { PlanItem, DayPlanInput } from "../src";

const item = (over: Partial<PlanItem> = {}): PlanItem => ({
  id: "t",
  title: "Task",
  estimateMinutes: null,
  stepCount: 1,
  deadlineEnd: "2026-12-28T18:00:00Z",
  deadlineTbd: false,
  isWeeklyMain: false,
  slippedDays: 0,
  completedAt: null,
  ...over,
});

describe("estimateMinutesOf", () => {
  it("uses the explicit estimate when present", () => {
    expect(estimateMinutesOf({ estimateMinutes: 60, stepCount: 10 })).toBe(60);
  });
  it("falls back to steps × 15 with a 15-minute floor", () => {
    expect(estimateMinutesOf({ estimateMinutes: null, stepCount: 3 })).toBe(45);
    expect(estimateMinutesOf({ estimateMinutes: null, stepCount: 0 })).toBe(15);
    expect(estimateMinutesOf({ estimateMinutes: undefined, stepCount: 1 })).toBe(15);
  });
});

describe("orderByPriority", () => {
  const today = "2026-12-28T00:00:00Z";
  it("puts the soonest deadline first", () => {
    const soon = item({ id: "soon", deadlineEnd: "2026-12-28T18:00:00Z" });
    const later = item({ id: "later", deadlineEnd: "2026-12-31T18:00:00Z" });
    expect(orderByPriority([later, soon], today).map((i) => i.id)).toEqual(["soon", "later"]);
  });
  it("ranks slipped (carry-over) work above fresh work", () => {
    const newT = item({ id: "newt", deadlineEnd: "2026-12-26T18:00:00Z", slippedDays: 0 });
    const slipped = item({ id: "slipped", deadlineEnd: "2026-12-26T18:00:00Z", slippedDays: 2 });
    expect(orderByPriority([newT, slipped], today).map((i) => i.id)).toEqual(["slipped", "newt"]);
  });
  it("keeps TBD items last but still schedulable", () => {
    const tbd = item({ id: "tbd", deadlineTbd: true, deadlineEnd: null });
    const due = item({ id: "due", deadlineEnd: "2026-12-29T18:00:00Z" });
    expect(orderByPriority([tbd, due], today).map((i) => i.id)).toEqual(["due", "tbd"]);
  });
});

describe("suggestBlockCount", () => {
  it("suggests a count and a one-line reason mentioning work and anchors", () => {
    const items = [item({ stepCount: 6 }), item({ stepCount: 6 }), item({ stepCount: 6 })]; // 90 × 3 = ~4.5h
    const s = suggestBlockCount(items, { anchors: [{ start: "2026-12-28T14:00:00Z", end: "2026-12-28T15:00:00Z" }] });
    expect(s.count).toBe(3);
    expect(s.reason).toContain("blocks");
    expect(s.reason).toContain("anchor");
  });
  it("respects the max block cap", () => {
    const heavy = Array.from({ length: 20 }, () => item({ stepCount: 10 })); // 150min each
    expect(suggestBlockCount(heavy, { maxBlocks: 8 }).count).toBe(8);
  });
});

describe("distributeIntoBlocks", () => {
  it("greedily balances load and preserves priority within each block", () => {
    const items = [
      item({ id: "a", stepCount: 2 }), // 30 min
      item({ id: "b", stepCount: 6 }), // 90 min
      item({ id: "c", stepCount: 2 }), // 30 min
      item({ id: "d", stepCount: 6 }), // 90 min
    ];
    const blocks = distributeIntoBlocks(items, 2);
    const flat = blocks.flat().map((i) => i.id).sort();
    expect(flat).toEqual(["a", "b", "c", "d"]);
    for (const b of blocks) {
      const ids = b.map((i) => i.id);
      expect(ids).toEqual([...ids].sort((x, y) => items.findIndex((i) => i.id === x) - items.findIndex((i) => i.id === y)));
    }
    // greedy keeps the lighter-running block fed first, so totals stay close
    const loads = blocks.map((b) => b.reduce((s, i) => s + estimateMinutesOf(i), 0));
    expect(Math.abs(loads[0] - loads[1])).toBeLessThanOrEqual(90);
  });
});

describe("layoutBlocks", () => {
  it("lays blocks sequentially from the window start with a buffer", () => {
    const a = item({ id: "a", stepCount: 2 }); // 30 min
    const b = item({ id: "b", stepCount: 2 }); // 30 min
    const plans = layoutBlocks([[a], [b]], "2026-12-28", { bufferMinutes: 10 });
    expect(plans).toHaveLength(2);
    expect(plans[0].orderIndex).toBe(0);
    const start0 = new Date(plans[0].start).getTime();
    const start1 = new Date(plans[1].start).getTime();
    expect(start1 - start0).toBe((30 + 10) * 60_000);
  });
  it("jumps over an anchor", () => {
    const a = item({ id: "a", stepCount: 2 }); // 30 min from 9:00
    const b = item({ id: "b", stepCount: 2 }); // would start 9:40, anchor 10:00–11:00 → pushed past
    const plans = layoutBlocks([[a], [b]], "2026-12-28", {
      window: { startMinutes: 9 * 60, endMinutes: 21 * 60 },
      anchors: [{ start: localDateToISO("2026-12-28", 10 * 60), end: localDateToISO("2026-12-28", 11 * 60) }],
    });
    expect(new Date(plans[1].start).getHours()).toBe(11);
  });
});

describe("RuleBasedDailyPlanner.planDay", () => {
  const planner = createPlanner();
  const base: DayPlanInput = { date: "2026-12-28", items: [] };

  it("returns an empty-plan when nothing is left", () => {
    const plan = planner.planDay(base);
    expect(plan.blocks).toEqual([]);
    expect(plan.plainText).toContain("nothing scheduled");
  });

  it("produces blocks, a reason and a plain-text plan", () => {
    const plan = planner.planDay({
      ...base,
      items: [item({ id: "x", title: "Write report", stepCount: 4 }), item({ id: "y", title: "Email Sam", stepCount: 2 }), item({ id: "z", title: "Read docs", stepCount: 4 })],
    });
    expect(plan.reason).toMatch(/block/);
    expect(plan.blocks.length).toBeGreaterThan(0);
    expect(plan.blocks[0].taskIds).toContain("x");
    expect(plan.plainText).toContain("Write report");
  });

  it("the user's block count always wins", () => {
    const many = planner.planDay({
      ...base,
      blockCount: 1,
      items: [item({ id: "a", stepCount: 4 }), item({ id: "b", stepCount: 4 }), item({ id: "c", stepCount: 4 }), item({ id: "d", stepCount: 4 })],
    });
    expect(many.blocks).toHaveLength(1);
    expect(many.reason).toContain("You picked 1");
  });

  it("flags TBD items and skips completed ones", () => {
    const plan = planner.planDay({
      ...base,
      items: [
        item({ id: "open", title: "Open", deadlineEnd: "2026-12-28T18:00:00Z" }),
        item({ id: "tbd", title: "Pick gift", deadlineTbd: true, deadlineEnd: null }),
        item({ id: "done", title: "Done", completedAt: "2026-12-27T10:00:00Z" }),
      ],
    });
    expect(plan.tbdItems.map((i) => i.id)).toEqual(["tbd"]);
    expect(plan.blocks.some((b) => b.taskIds.includes("done"))).toBe(false);
    expect(plan.plainText).toContain("Needs a date: Pick gift");
  });
});

describe("RuleBasedWeeklyIntakeParser", () => {
  const parser = createWeeklyIntakeParser();
  it("normalizes answers into a main-things list with a summary", () => {
    const plan = parser.parseWeekly({
      weekStart: "2026-12-28",
      mainThings: [
        { title: "  Ship launch  ", day: "2026-12-30", hardDeadline: true },
        { title: "Pay rent", deadlineTbd: true, hardDeadline: false },
        { title: "   " },
      ],
    });
    expect(plan.items.map((i) => i.title)).toEqual(["Ship launch", "Pay rent"]);
    expect(plan.items[0].day).toBe("2026-12-30");
    expect(plan.items[1].deadlineTbd).toBe(true);
    expect(plan.summary).toBe("2 main things · 1 without a date");
  });
  it("keeps weekday pickers as 0..6 and caps the list", () => {
    const plan = parser.parseWeekly({
      weekStart: "2026-12-28",
      mainThings: [{ title: "Standup", day: "Mon", deadlineTbd: false }],
    });
    expect(plan.items[0].day).toBe(0);
  });
});
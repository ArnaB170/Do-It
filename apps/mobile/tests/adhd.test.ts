import { describe, expect, it } from "vitest";
import {
  countCompletedToday,
  nextStepsPreview,
  pickTaskForMe,
  reschedulePresets,
  splitShortStack,
  type PickableTask,
} from "../src/lib/adhd-helpers";
import { DEFAULT_FOCUS_PREFS, parseFocusPrefs, serializeFocusPrefs } from "../src/lib/preferences-plan";

const task = (id: string, doneCount: number, stepCount: number, deadlineEnd: string): PickableTask => ({
  id,
  title: `Task ${id}`,
  deadlineEnd,
  doneCount,
  stepCount,
  progress: stepCount > 0 ? doneCount / stepCount : 0,
});

describe("focus preferences", () => {
  it("defaults safely and round-trips serialized focus prefs", () => {
    expect(parseFocusPrefs(null)).toEqual(DEFAULT_FOCUS_PREFS);
    expect(parseFocusPrefs("{bad")).toEqual(DEFAULT_FOCUS_PREFS);
    const custom = { calmMode: true, gentleOverdue: false, hideTimer: true, liveWallpaperScope: "lock" as const };
    expect(parseFocusPrefs(serializeFocusPrefs(custom))).toEqual(custom);
  });
});

describe("short stack & pick for me", () => {
  it("keeps up to 3 focus tasks with the pinned live task first", () => {
    const items = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }, { id: "e" }];
    expect(splitShortStack(items, "d", 3)).toEqual({
      focus: [{ id: "d" }, { id: "a" }, { id: "b" }],
      later: [{ id: "c" }, { id: "e" }],
    });
    expect(splitShortStack(items.slice(0, 3), "c", 3)).toEqual({
      focus: [{ id: "a" }, { id: "b" }, { id: "c" }],
      later: [],
    });
  });

  it("picks the easiest/closest task and respects excludeId", () => {
    const now = new Date("2026-12-18T12:00:00Z");
    expect(pickTaskForMe([], now)).toBeNull();

    const pool = [
      task("many", 0, 6, "2026-12-19T12:00:00Z"),
      task("almost", 3, 4, "2026-12-22T12:00:00Z"),
      task("medium", 1, 3, "2026-12-21T12:00:00Z"),
    ];
    const first = pickTaskForMe(pool, now)!;
    expect(first.task.id).toBe("almost");
    expect(first.reason).toBe("Only 1 step left");

    const second = pickTaskForMe(pool, now, "almost")!;
    expect(second.task.id).toBe("medium");
  });
});

describe("rollover presets, wins, and now/next steps", () => {
  it("omits Tonight when it is already close to or past 21:00", () => {
    const morning = new Date(2026, 11, 18, 10, 0, 0);
    expect(reschedulePresets(morning).map((p) => p.key)).toEqual(["tonight", "tomorrow", "3d", "week"]);

    const lateNight = new Date(2026, 11, 18, 20, 45, 0);
    expect(reschedulePresets(lateNight).map((p) => p.key)).toEqual(["tomorrow", "3d", "week"]);
  });

  it("counts only tasks completed on today's local calendar day", () => {
    const now = new Date(2026, 11, 18, 15, 0, 0);
    const todayIso = new Date(2026, 11, 18, 9, 30, 0).toISOString();
    const yesterdayIso = new Date(2026, 11, 17, 23, 0, 0).toISOString();
    expect(
      countCompletedToday(
        [{ completedAt: null }, { completedAt: todayIso }, { completedAt: yesterdayIso }],
        now,
      ),
    ).toBe(1);
  });

  it("extracts the first and second unchecked steps for Now & Next", () => {
    const steps = [
      { id: "1", done: true },
      { id: "2", done: false },
      { id: "3", done: false },
    ];
    expect(nextStepsPreview(steps)).toEqual({
      current: { id: "2", done: false },
      next: { id: "3", done: false },
      remainingCount: 2,
    });
    expect(nextStepsPreview([{ id: "1", done: true }])).toEqual({
      current: null,
      next: null,
      remainingCount: 0,
    });
  });
});

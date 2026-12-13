import { describe, expect, it } from "vitest";
import { derive, formatTimeLeft, paceStatus, timeLeft } from "../src";

const start = new Date("2026-01-01T00:00:00Z");
const end = new Date("2026-01-11T00:00:00Z");
const at = (days: number) => new Date(start.getTime() + days * 86400_000);
const steps = (done: number, total: number) => Array.from({ length: total }, (_, i) => ({ id: `s${i}`, label: `S${i}`, done: i < done }));

describe("paceStatus", () => {
  it("classifies pace with the web thresholds", () => {
    expect(paceStatus(derive(steps(5, 10), { start, end }, at(5))).kind).toBe("on-track");
    expect(paceStatus(derive(steps(8, 10), { start, end }, at(5))).kind).toBe("ahead");
    expect(paceStatus(derive(steps(4, 10), { start, end }, at(5))).kind).toBe("slightly-behind");
    expect(paceStatus(derive(steps(2, 10), { start, end }, at(5)))).toMatchObject({ kind: "falling-behind", tone: "bad" });
    expect(paceStatus(derive(steps(2, 10), { start, end }, at(12))).kind).toBe("overdue");
    expect(paceStatus(derive(steps(10, 10), { start, end }, at(12)))).toMatchObject({ kind: "complete", label: "Complete", tone: "good" });
  });
});

describe("timeLeft", () => {
  it("breaks down remaining and overdue time", () => {
    const t = timeLeft(end, new Date(end.getTime() - (2 * 86400 + 4 * 3600 + 5 * 60 + 7) * 1000));
    expect(t).toMatchObject({ overdue: false, days: 2, hours: 4, minutes: 5, seconds: 7 });
    expect(formatTimeLeft(t)).toBe("2d 4h");
    expect(formatTimeLeft(timeLeft(end, new Date(end.getTime() - (3 * 3600 + 2 * 60) * 1000)))).toBe("3h 02m");
    expect(formatTimeLeft(timeLeft(end, new Date(end.getTime() - 65_000)))).toBe("1m 05s");
    const late = timeLeft(end, new Date(end.getTime() + 90 * 60_000));
    expect(late.overdue).toBe(true);
    expect(formatTimeLeft(late)).toBe("1h 30m overdue");
  });
});

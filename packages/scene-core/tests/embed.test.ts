import { describe, expect, it } from "vitest";
import { EMBED_MAX_STEPS, encodeSceneMessage, parseSceneMessage } from "../src";

const good = {
  themeId: "bonsai",
  steps: [{ id: "a", label: "Buy flour", done: true }, { id: "b", label: "Bake", done: false, weight: 2 }],
  deadline: { start: "2026-12-01T00:00:00Z", end: "2026-12-20T00:00:00Z" },
  now: "2026-12-10T00:00:00Z",
  title: "Make a cake",
};

describe("parseSceneMessage", () => {
  it("accepts the shape the host sends", () => {
    const m = parseSceneMessage(encodeSceneMessage(good));
    expect(m).not.toBeNull();
    expect(m!.themeId).toBe("bonsai");
    expect(m!.steps).toEqual([{ id: "a", label: "Buy flour", done: true }, { id: "b", label: "Bake", done: false, weight: 2 }]);
    expect(m!.deadline.end.toISOString()).toBe("2026-12-20T00:00:00.000Z");
    expect(m!.now?.toISOString()).toBe("2026-12-10T00:00:00.000Z");
    expect(m!.title).toBe("Make a cake");
    expect(m!.reducedMotion).toBeUndefined();
    expect(parseSceneMessage(encodeSceneMessage({ ...good, reducedMotion: true }))!.reducedMotion).toBe(true);
    expect(parseSceneMessage(encodeSceneMessage({ ...good, deadline: { start: 0, end: 86_400_000 }, now: undefined }))!.now).toBeUndefined();
  });

  it("ignores anything that is not a JSON string of the expected shape", () => {
    const bad: unknown[] = [
      undefined, null, 42, {}, good, "", "ready", "not json", "{", "[]", "null",
      JSON.stringify({ ...good, type: "other" }),
      JSON.stringify({ ...good }), // missing type
      encodeSceneMessage({ ...good, steps: [{ id: "a", label: "x", done: "yes" as unknown as boolean }] }),
      encodeSceneMessage({ ...good, steps: [{ id: "", label: "x", done: true }] }),
      encodeSceneMessage({ ...good, steps: [{ id: "a", label: "x", done: true, weight: -1 }] }),
      encodeSceneMessage({ ...good, deadline: { start: "nope", end: "2026-12-20" } }),
      encodeSceneMessage({ ...good, steps: Array.from({ length: EMBED_MAX_STEPS + 1 }, (_, i) => ({ id: `s${i}`, label: "x", done: false })) }),
      "x".repeat(300_000),
    ];
    for (const b of bad) expect(parseSceneMessage(b)).toBeNull();
  });

  it("keeps labels and titles as plain text and drops duplicate ids", () => {
    const m = parseSceneMessage(encodeSceneMessage({
      ...good,
      title: "<img src=x onerror=alert(1)>\u0000‮",
      steps: [{ id: "a", label: "<script>alert(1)</script>\n\tline", done: false }, { id: "a", label: "dupe", done: true }],
    }))!;
    expect(m.steps).toHaveLength(1);
    // Stays a literal string (the renderer outputs it as a text node, never HTML); control/bidi chars removed.
    expect(m.steps[0].label).toBe("<script>alert(1)</script> line");
    expect(m.title).toBe("<img src=x onerror=alert(1)>");
    expect(parseSceneMessage(encodeSceneMessage({ ...good, steps: [{ id: "a", label: "y".repeat(5000).slice(0, 2000), done: false }] }))!.steps[0].label.length).toBeLessThanOrEqual(200);
  });

  it("ignores prototype pollution attempts", () => {
    const m = parseSceneMessage(`{"type":"scene","themeId":"bonsai","steps":[],"deadline":{"start":0,"end":1},"__proto__":{"polluted":true}}`);
    expect(m).not.toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});

import { describe, expect, it } from "vitest";
import {
  encodeSceneMessage, encodeWallpaperScene, parseSceneMessage, parseWallpaperResult, parseWallpaperScene,
  pickWallpaperSteps, wallpaperLayout, WALLPAPER_EXPORT_SCENE, WALLPAPER_EXPORT_SCENE_FRAMES, WALLPAPER_MAX_SIDE,
} from "../src";

const base = {
  themeId: "bonsai",
  steps: [{ id: "a", label: "A", done: true }, { id: "b", label: "B", done: false }],
  deadline: { start: "2026-12-01T00:00:00Z", end: "2026-12-20T00:00:00Z" },
  title: "Cake",
};

describe("parseWallpaperScene", () => {
  it("accepts the scene message plus size", () => {
    const m = parseWallpaperScene(encodeWallpaperScene({ ...base, width: 1080, height: 2400, safeTop: 96 }))!;
    expect(m).toMatchObject({ width: 1080, height: 2400, safeTop: 96, themeId: "bonsai", title: "Cake" });
    expect(m.steps).toHaveLength(2);
  });
  it("scales oversized requests down, keeping the ratio", () => {
    const m = parseWallpaperScene(encodeWallpaperScene({ ...base, width: 4320, height: 9600, safeTop: 400 }))!;
    expect(Math.max(m.width, m.height)).toBe(WALLPAPER_MAX_SIDE);
    expect(m.width / m.height).toBeCloseTo(0.45, 2);
    expect(m.safeTop).toBe(Math.round(400 * (WALLPAPER_MAX_SIDE / 9600)));
  });
  it("ignores malformed input", () => {
    for (const bad of [
      "export", WALLPAPER_EXPORT_SCENE, "ready", "{}", encodeSceneMessage(base), // no size
      encodeWallpaperScene({ ...base, width: 10, height: 2400, safeTop: 0 }),
      encodeWallpaperScene({ ...base, width: Number.NaN, height: 2400, safeTop: 0 }),
      JSON.stringify({ ...base, type: "scene", width: "1080", height: 2400 }),
    ]) expect(parseWallpaperScene(bad)).toBeNull();
    expect(WALLPAPER_EXPORT_SCENE).toBe("export-scene");
    // the plain /embed parser still accepts a wallpaper message (extra keys are dropped)
    expect(parseSceneMessage(encodeWallpaperScene({ ...base, width: 1080, height: 2400, safeTop: 0 }))).not.toBeNull();
  });
});

describe("parseWallpaperResult", () => {
  const png = "iVBORw0KGgo" + "A".repeat(200 - 11);
  it("accepts a PNG result and errors", () => {
    expect(parseWallpaperResult(JSON.stringify({ type: "wallpaper", png, width: 1080, height: 2400 }))).toMatchObject({ type: "wallpaper", width: 1080 });
    expect(parseWallpaperResult(JSON.stringify({ type: "wallpaper-error", message: "x".repeat(500) }))).toEqual({ type: "wallpaper-error", message: "x".repeat(200) });
  });
  it("rejects anything that is not a base64 PNG", () => {
    for (const bad of [
      "ready", "nope", JSON.stringify({ type: "wallpaper", png: "/9j/" + "A".repeat(196), width: 1, height: 1 }), // JPEG
      JSON.stringify({ type: "wallpaper", png: png.slice(0, -1) + "!", width: 1080, height: 2400 }),
      JSON.stringify({ type: "wallpaper", png, width: 99999, height: 2400 }),
      JSON.stringify({ type: "wallpaper", png: "iVBORw0KGgo=", width: 10, height: 10 }),
    ]) expect(parseWallpaperResult(bad)).toBeNull();
  });
  it("accepts valid wallpaper-frames loops and rejects malformed ones", () => {
    expect(WALLPAPER_EXPORT_SCENE_FRAMES).toBe("export-scene-frames");
    const ok = parseWallpaperResult(
      JSON.stringify({ type: "wallpaper-frames", frames: [png, png], fps: 9, pixel: true, width: 300, height: 200 }),
    );
    expect(ok).toEqual({ type: "wallpaper-frames", frames: [png, png], fps: 9, pixel: true, width: 300, height: 200 });
    for (const bad of [
      JSON.stringify({ type: "wallpaper-frames", frames: [], fps: 9, pixel: true, width: 300, height: 200 }),
      JSON.stringify({ type: "wallpaper-frames", frames: Array(17).fill(png), fps: 9, pixel: true, width: 300, height: 200 }),
      JSON.stringify({ type: "wallpaper-frames", frames: ["not-a-png"], fps: 9, pixel: true, width: 300, height: 200 }),
      JSON.stringify({ type: "wallpaper-frames", frames: [png], fps: 0, pixel: true, width: 300, height: 200 }),
      JSON.stringify({ type: "wallpaper-frames", frames: [png], fps: 30, pixel: true, width: 300, height: 200 }),
    ]) expect(parseWallpaperResult(bad)).toBeNull();
  });
});

describe("wallpaperLayout", () => {
  it("keeps the top quarter empty and stacks scene then panel above the bottom inset", () => {
    for (const [w, h, top] of [[1080, 2400, 96], [1440, 3200, 140], [720, 1280, 50], [1080, 1920, 72]]) {
      const l = wallpaperLayout(w, h, top, 3 / 2);
      expect(l.scene.y).toBeGreaterThanOrEqual(h * 0.25 - 1);
      expect(l.scene.x + l.scene.w).toBeLessThanOrEqual(w);
      expect(l.panel.y).toBeGreaterThan(l.scene.y + l.scene.h);
      expect(l.panel.y + l.panel.h).toBeLessThanOrEqual(Math.round(h * 0.91));
      expect(l.panel.h).toBeGreaterThan(h * 0.2);
      expect(l.scene.w / l.scene.h).toBeCloseTo(1.5, 1);
    }
  });
});

describe("pickWallpaperSteps", () => {
  const steps = (done: boolean[]) => done.map((d, i) => ({ id: `s${i}`, label: `S${i}`, done: d }));
  it("lists unchecked first, at most 6, then +N more", () => {
    const r = pickWallpaperSteps(steps([true, false, true, false, false, false, false, false, false]), 12);
    expect(r.shown.map((s) => s.id)).toEqual(["s1", "s3", "s4", "s5", "s6", "s7"]);
    expect(r.more).toBe(3);
  });
  it("gives a row to +N more when space is short", () => {
    const r = pickWallpaperSteps(steps([false, false, false, false, false]), 3);
    expect(r.shown).toHaveLength(2);
    expect(r.more).toBe(3);
    expect(pickWallpaperSteps(steps([false, true]), 6)).toMatchObject({ more: 0 });
    expect(pickWallpaperSteps(steps([false, false]), 0)).toMatchObject({ shown: [], more: 2 });
  });
});

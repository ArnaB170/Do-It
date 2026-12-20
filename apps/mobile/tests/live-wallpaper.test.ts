import { describe, expect, it } from "vitest";
import { registerRemoteThemeIds } from "@do-it/data";
import { parseWallpaperScene } from "@do-it/scene-core";
import {
  encodeLiveWallpaperState,
  LIVE_SCENE_SIZE,
  liveSceneMessage,
  liveSceneSignature,
  shouldCaptureAnimatedLiveScene,
  themeBackground,
  type LiveWallpaperTaskInput,
} from "../src/lib/live-wallpaper-state";
import { setThemeCatalogEntries } from "../src/lib/theme-catalog-plan";

const baseTask: LiveWallpaperTaskInput = {
  id: "task-123",
  themeId: "potion-jar",
  title: "Ship live wallpaper",
  deadlineStart: "2026-12-10T00:00:00Z",
  deadlineEnd: "2026-12-20T00:00:00Z",
  steps: [
    { id: "s1", label: "Write store", done: true, weight: 2 },
    { id: "s2", label: "Draw service", done: false, weight: 1 },
  ],
};

describe("live wallpaper state", () => {
  it("resolves theme backgrounds and falls back for unknown themes", () => {
    expect(themeBackground("bonsai")).toBe("#e9e2d2");
    expect(themeBackground("potion-jar")).toBe("#140d0c");
    expect(themeBackground("not-a-theme")).toBe("#e9e2d2");
  });

  it("encodes task state cleanly without auth fields", () => {
    const now = new Date("2026-12-14T10:00:00Z");
    const raw = encodeLiveWallpaperState(baseTask, now, {
      calmMode: true,
      gentleOverdue: true,
      hideTimer: true,
      liveWallpaperScope: "lock",
    });
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    expect(Object.keys(parsed).sort()).toEqual([
      "background",
      "calmMode",
      "deadlineEndMs",
      "deadlineStartMs",
      "gentleOverdue",
      "hideTimer",
      "lockScreenOnly",
      "steps",
      "taskId",
      "themeId",
      "title",
      "updatedAtMs",
    ]);
    expect(parsed).toMatchObject({
      taskId: "task-123",
      themeId: "potion-jar",
      background: "#140d0c",
      title: "Ship live wallpaper",
      calmMode: true,
      gentleOverdue: true,
      hideTimer: true,
      lockScreenOnly: true,
      deadlineStartMs: Date.parse("2026-12-10T00:00:00Z"),
      deadlineEndMs: Date.parse("2026-12-20T00:00:00Z"),
      updatedAtMs: now.getTime(),
    });

    const fallback = JSON.parse(encodeLiveWallpaperState({ ...baseTask, themeId: "unknown" }, now));
    expect(fallback.themeId).toBe("bonsai");
    expect(fallback.background).toBe("#e9e2d2");

    const naruto = JSON.parse(encodeLiveWallpaperState({ ...baseTask, themeId: "naruto-pain" }, now));
    expect(naruto.themeId).toBe("naruto-pain");
    expect(naruto.background).toBe("#12101d");

    const zoro = JSON.parse(encodeLiveWallpaperState({ ...baseTask, themeId: "zoro-workout" }, now));
    expect(zoro.themeId).toBe("zoro-workout");
    expect(zoro.background).toBe("#121a21");

    const monarch = JSON.parse(encodeLiveWallpaperState({ ...baseTask, themeId: "shadow-monarch" }, now));
    expect(monarch.themeId).toBe("shadow-monarch");
    expect(monarch.background).toBe("#07070e");

    const lofi = JSON.parse(encodeLiveWallpaperState({ ...baseTask, themeId: "lofi-desk" }, now));
    expect(lofi.themeId).toBe("lofi-desk");
    expect(lofi.background).toBe("#0b1021");
  });

  it("tracks visual scene signature across step completion, weights, and theme", () => {
    const sig0 = liveSceneSignature(baseTask);
    const renamed: LiveWallpaperTaskInput = { ...baseTask, title: "Renamed title" };
    expect(liveSceneSignature(renamed)).toBe(sig0);
    expect(liveSceneSignature({ ...baseTask, themeId: "constellation" })).not.toBe(sig0);
    expect(
      liveSceneSignature({
        ...baseTask,
        steps: [
          { id: "s1", label: "Write store", done: true, weight: 2 },
          { id: "s2", label: "Draw service", done: true, weight: 1 },
        ],
      }),
    ).not.toBe(sig0);
  });

  it("builds a valid 3:2 scene-only embed message", () => {
    const msg = liveSceneMessage(baseTask, new Date("2026-12-14T10:00:00Z"));
    const parsed = parseWallpaperScene(msg);
    expect(parsed).toMatchObject({
      width: LIVE_SCENE_SIZE.width,
      height: LIVE_SCENE_SIZE.height,
      safeTop: 0,
      themeId: "potion-jar",
      title: "Ship live wallpaper",
    });
  });

  it("enables animated frame-loop capture and accentColors for remote themes", () => {
    expect(shouldCaptureAnimatedLiveScene("lofi-desk")).toBe(false);
    expect(shouldCaptureAnimatedLiveScene("shadow-monarch")).toBe(false);
    expect(shouldCaptureAnimatedLiveScene("zoro-workout")).toBe(false);
    expect(shouldCaptureAnimatedLiveScene("naruto-pain")).toBe(false);
    expect(shouldCaptureAnimatedLiveScene("bonsai")).toBe(false);

    registerRemoteThemeIds(["gojo-domain"]);
    setThemeCatalogEntries([
      {
        id: "gojo-domain",
        name: "Gojo Domain",
        background: "#05070e",
        aspect: 1.5,
        colors: ["#55d8ff", "#9d4edd", "#ffffff"],
      },
    ]);
    expect(shouldCaptureAnimatedLiveScene("gojo-domain")).toBe(true);
    const encoded = JSON.parse(
      encodeLiveWallpaperState({ ...baseTask, themeId: "gojo-domain" }, new Date("2026-12-14T10:00:00Z")),
    );
    expect(encoded.themeId).toBe("gojo-domain");
    expect(encoded.background).toBe("#05070e");
    expect(encoded.accentColors).toEqual(["#55d8ff", "#9d4edd", "#ffffff"]);
    setThemeCatalogEntries([]);
  });
});

import { describe, expect, it } from "vitest";
import { parseWallpaperScene } from "@do-it/scene-core";
import { fromTarget, lockedWebViewProps } from "../src/lib/locked-webview";
import { embedTarget } from "../src/lib/embed-url";
import { wallpaperMessage, wallpaperSize } from "../src/lib/wallpaper-request";

const target = embedTarget("https://doit-pink.vercel.app")!;

describe("locked WebView rules", () => {
  it("block every navigation off the site's exact origin", () => {
    const p = lockedWebViewProps(target);
    expect(p.originWhitelist).toEqual(["*"]); // so nothing is handed to the phone's browser
    expect(p.onShouldStartLoadWithRequest({ url: "https://doit-pink.vercel.app/embed/wallpaper" })).toBe(true);
    for (const url of ["https://doit-pink.vercel.app.evil.com/", "http://doit-pink.vercel.app/", "file:///sdcard/x", "intent://x", "https://google.com"]) {
      expect(p.onShouldStartLoadWithRequest({ url })).toBe(false);
    }
    expect(p).toMatchObject({ allowFileAccess: false, mixedContentMode: "never", incognito: true, sharedCookiesEnabled: false, thirdPartyCookiesEnabled: false, setSupportMultipleWindows: false });
  });
  it("only trusts messages from the page itself", () => {
    expect(fromTarget("https://doit-pink.vercel.app/embed/wallpaper", target)).toBe(true);
    expect(fromTarget("about:blank", target)).toBe(false);
    expect(fromTarget(undefined, target)).toBe(false);
    expect(fromTarget("https://evil.com/embed", target)).toBe(false);
  });
});

describe("wallpaper request", () => {
  it("uses the physical screen size in portrait and the status-bar inset in pixels", () => {
    expect(wallpaperSize({ width: 411.4, height: 914.3, scale: 2.625 }, 24)).toEqual({ width: 1080, height: 2400, safeTop: 63 });
    expect(wallpaperSize({ width: 914.3, height: 411.4, scale: 2.625 }, 0)).toMatchObject({ width: 1080, height: 2400 });
  });
  it("sends scene data only, and the page accepts it", () => {
    const raw = wallpaperMessage(
      { themeId: "not-a-theme", title: "Cake", deadlineStart: "2026-12-10T00:00:00Z", deadlineEnd: "2026-12-16T00:00:00Z", steps: [{ id: "a", label: "Bake", done: true, weight: 1 }] },
      { width: 1080, height: 2400, safeTop: 63 },
      new Date("2026-12-13T00:00:00Z"),
    );
    const json = JSON.parse(raw);
    expect(Object.keys(json).sort()).toEqual(["deadline", "height", "now", "safeTop", "steps", "themeId", "title", "type", "width"]);
    expect(json.themeId).toBe("bonsai");
    expect(parseWallpaperScene(raw)).toMatchObject({ width: 1080, height: 2400, safeTop: 63, title: "Cake" });
  });
});

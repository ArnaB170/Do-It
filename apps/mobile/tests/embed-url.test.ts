import { describe, expect, it } from "vitest";
import { encodeSceneMessage, parseSceneMessage } from "@do-it/scene-core";
import { embedTarget, isAllowedUrl } from "../src/lib/embed-url";

describe("embedTarget", () => {
  it("builds the /embed URL from EXPO_PUBLIC_WEB_URL", () => {
    expect(embedTarget("https://doit-pink.vercel.app")).toEqual({ origin: "https://doit-pink.vercel.app", embedUrl: "https://doit-pink.vercel.app/embed" });
    expect(embedTarget("https://DoIt-Pink.vercel.app/some/path/")).toEqual({ origin: "https://doit-pink.vercel.app", embedUrl: "https://doit-pink.vercel.app/embed" });
    expect(embedTarget("https://example.com:443")!.origin).toBe("https://example.com");
    expect(embedTarget("http://192.168.1.20:3000")!.embedUrl).toBe("http://192.168.1.20:3000/embed");
    expect(embedTarget("http://localhost:3000")!.origin).toBe("http://localhost:3000");
  });
  it("refuses missing, insecure or odd URLs", () => {
    for (const bad of [undefined, "", "doit-pink.vercel.app", "http://doit-pink.vercel.app", "ftp://x.com", "javascript:alert(1)", "https://user:pw@doit-pink.vercel.app", "https://", "file:///etc/passwd"]) {
      expect(embedTarget(bad)).toBeNull();
    }
  });
});

describe("isAllowedUrl", () => {
  const origin = "https://doit-pink.vercel.app";
  it("allows only the exact origin", () => {
    expect(isAllowedUrl("https://doit-pink.vercel.app/embed", origin)).toBe(true);
    expect(isAllowedUrl("https://doit-pink.vercel.app/_next/static/chunk.js", origin)).toBe(true);
    expect(isAllowedUrl("about:blank", origin)).toBe(true);
    for (const bad of [
      "https://doit-pink.vercel.app.evil.com/embed",
      "https://evil.com/?https://doit-pink.vercel.app",
      "http://doit-pink.vercel.app/embed",
      "https://doit-pink.vercel.app:8443/embed",
      "https://attacker@doit-pink.vercel.app/embed",
      "https://evil.com#https://doit-pink.vercel.app",
      "javascript:alert(1)",
      "file:///data/app",
      "data:text/html,<script>1</script>",
      "intent://scan/#Intent;scheme=zxing;end",
      "mailto:a@b.co",
    ]) expect(isAllowedUrl(bad, origin)).toBe(false);
  });
});

describe("scene message from the app", () => {
  it("is accepted by the web page's parser and carries no user data", () => {
    const raw = encodeSceneMessage({
      themeId: "potion-jar",
      steps: [{ id: "8c2f…", label: "Mix", done: true, weight: 1 }],
      deadline: { start: "2026-12-10T00:00:00.000Z", end: "2026-12-20T00:00:00.000Z" },
      title: "Brew",
      now: Date.parse("2026-12-14T00:00:00Z"),
    });
    expect(Object.keys(JSON.parse(raw)).sort()).toEqual(["deadline", "now", "steps", "themeId", "title", "type"]);
    expect(parseSceneMessage(raw)!.steps[0]).toMatchObject({ label: "Mix", done: true });
  });
});

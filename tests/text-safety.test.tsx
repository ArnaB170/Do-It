// @vitest-environment jsdom
import { describe, expect, it, beforeAll, vi } from "vitest";
import { act, render, fireEvent } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { ProgressScene } from "@/lib/scene-engine";
import { toPlainText } from "@/lib/scene-engine/render";

beforeAll(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as any;
  (globalThis as any).ResizeObserver = class { observe() {} disconnect() {} };
  (SVGElement.prototype as any).getBBox = () => ({ x: 0, y: 0, width: 10, height: 10 });
  HTMLCanvasElement.prototype.getContext = (() => null) as any;
  if (!(globalThis as any).CSS) (globalThis as any).CSS = { escape: (s: string) => s.replace(/["\\]/g, "\\$&") };
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

const XSS = `<img src=x onerror="window.__pwned=1"><script>window.__pwned=1</script>`;

describe("text safety", () => {
  it("renders theme name and step labels as text, never HTML", async () => {
    const config = JSON.parse(readFileSync("themes/night-skyline.json", "utf8"));
    config.meta.name = `<b onmouseover="window.__pwned=1">Evil</b>`;
    const steps = [
      { id: "a", label: XSS, done: true },
      { id: "b", label: `</title><svg onload=alert(1)>`, done: false },
    ];
    let view!: ReturnType<typeof render>;
    await act(async () => {
      view = render(<ProgressScene config={config} steps={steps} deadline={{ start: new Date(0), end: new Date(1e10) }} now={new Date(5e9)} />);
    });
    const root = view.container;

    // no element was created from any of those strings
    expect(root.querySelector("img, script, b, title")).toBeNull();
    expect(root.querySelectorAll("svg").length).toBe(1); // only the scene's own <svg>
    expect((window as any).__pwned).toBeUndefined();

    // the text survives literally in attributes
    const group = root.querySelector('[role="group"]')!;
    expect(group.getAttribute("aria-label")).toContain(`<b onmouseover="window.__pwned=1">Evil</b>`);
    const slot = root.querySelector('[data-slot-wrap][tabindex="0"]')!;
    expect(slot.getAttribute("aria-label")).toContain("<img src=x");

    // tooltip shows the label as text
    await act(async () => { fireEvent.focus(slot); });
    const tip = root.querySelector('[role="tooltip"]')!;
    expect(tip).not.toBeNull();
    expect(tip.textContent).toContain(`<img src=x onerror="window.__pwned=1">`);
    expect(tip.querySelector("img, script")).toBeNull();
    expect(tip.innerHTML).toContain("&lt;img");
    view.unmount();
  });

  it("renders the task title in text nodes as plain text", async () => {
    const config = JSON.parse(readFileSync("themes/constellation.json", "utf8"));
    let view!: ReturnType<typeof render>;
    await act(async () => {
      view = render(<ProgressScene config={config} title={XSS} steps={[{ id: "a", label: "a", done: true }]} deadline={{ start: new Date(0), end: new Date(1e10) }} now={new Date(5e9)} />);
    });
    const text = view.container.querySelector("svg text")!;
    expect(text.textContent).toContain("<img src=x");
    expect(view.container.querySelector("img, script")).toBeNull();
    view.unmount();
    await act(async () => {
      view = render(<ProgressScene config={config} steps={[{ id: "a", label: "a", done: true }]} deadline={{ start: new Date(0), end: new Date(1e10) }} now={new Date(5e9)} />);
    });
    expect(view.container.querySelector("svg text")!.textContent).toBe("Your Constellation");
    view.unmount();
  });

  it("toPlainText strips control and bidi-override characters and caps length", () => {
    expect(toPlainText("a\u0000b\u202Ec\nd")).toBe("a b c d");
    expect(toPlainText("x".repeat(500))).toHaveLength(200);
    expect(toPlainText(undefined)).toBe("");
  });
});

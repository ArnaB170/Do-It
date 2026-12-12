import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { validateTheme } from "@/lib/scene-engine/validate";
import { buildSlotLayers } from "@/lib/scene-engine/slots";

const theme = validateTheme(JSON.parse(readFileSync("themes/constellation.json", "utf8"))).config;
const steps = (ids: string[]) => ids.map((id) => ({ id, label: id }));
const positions = (ids: string[]) =>
  new Map(buildSlotLayers(theme, steps(ids)).get("stars")!.slots.map((s) => [s.stepIds[0], [s.transform.x, s.transform.y]] as const));

describe("scatter keyBy: step", () => {
  const ids = Array.from({ length: 12 }, (_, i) => `step-${i}`);

  it("is deterministic, and mostly independent of list order", () => {
    const a = positions(ids);
    expect(positions(ids)).toEqual(a);
    const b = positions([...ids].reverse());
    const same = ids.filter((id) => b.get(id)![0] === a.get(id)![0] && b.get(id)![1] === a.get(id)![1]).length;
    expect(same / ids.length).toBeGreaterThan(0.6);
  });

  it("keeps every star in the area, at least minDistance apart", () => {
    const pts = [...positions(ids).values()];
    for (const [x, y] of pts) {
      expect(x).toBeGreaterThanOrEqual(78); expect(x).toBeLessThanOrEqual(402);
      expect(y).toBeGreaterThanOrEqual(40); expect(y).toBeLessThanOrEqual(196);
    }
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) expect(Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1])).toBeGreaterThanOrEqual(54);
  });

  it("mostly keeps positions when a step is removed or added", () => {
    const all = positions(ids);
    let kept = 0, total = 0;
    for (const drop of ids) {
      const after = positions(ids.filter((x) => x !== drop));
      for (const [id, p] of after) { total++; if (all.get(id)![0] === p[0] && all.get(id)![1] === p[1]) kept++; }
    }
    expect(kept / total).toBeGreaterThan(0.95);
    const grown = positions([...ids, "new-step"]);
    for (const id of ids) expect(grown.get(id)).toEqual(all.get(id));
  });
});

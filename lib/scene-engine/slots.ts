/** Builds the slots (placed per-step elements) for every perStepElement layer. */
import type { PerStepElementLayer, ThemeConfig } from "./schema";
import { assignSteps, type StepInfo } from "./derive";
import { toPlainText } from "./render";
import { computeLayout } from "./layouts";
import { computeCells, type Cell } from "./cells";
import { applySlotTransform, clamp, hashStr, rand, type Pt, type SlotTransform } from "./math";
import { num, type Vars } from "./expr";

export interface SlotInfo {
  key: string;
  layerId: string;
  index: number;
  transform: SlotTransform;
  vars: Vars;
  stepIds: string[];
  labels: string[];
  filler: boolean;
  emit: Pt;
  pivot: Pt;
  cells: Cell[];
}

export interface SlotLayer {
  layer: PerStepElementLayer;
  slots: SlotInfo[];
}

export function buildSlotLayers(theme: ThemeConfig, steps: (Pick<StepInfo, "id" | "label"> & { weight?: number })[]): Map<string, SlotLayer> {
  const out = new Map<string, SlotLayer>();
  const seed = theme.meta.seed;
  for (const layer of theme.layers) {
    if (layer.kind !== "perStepElement") continue;
    const lh = hashStr(layer.id);
    const n = clamp(steps.length, layer.count.min, Math.max(layer.count.min, layer.count.max));
    const assign = assignSteps(steps.length, n, layer.distribute);
    const w = (i: number) => { const x = steps[i].weight; return typeof x === "number" && Number.isFinite(x) && x > 0 ? x : 1; };
    const slotWeights = assign.map((idx) => idx.reduce((a, i) => a + w(i), 0));
    const keys = assign.map((idx, j) => (idx.length ? steps[idx[0]].id : `filler${j}`));
    const placed = computeLayout(layer.layout, n, seed, lh, slotWeights, keys);
    const slots: SlotInfo[] = placed.map((p, j) => {
      const idx = assign[j];
      const own = idx.map((i) => steps[i]);
      const key = own.length ? `${layer.id}:${own[0].id}` : `${layer.id}:filler${j}`;
      const vars = { ...p.vars, rot: p.transform.rotate, sc: p.transform.scale, flip: p.transform.flip };
      const el = layer.element;
      const cells = el.cells ? computeCells(el.cells, vars, own.length, Math.floor(rand(seed, lh, j, 99) * 1e9)) : [];
      return {
        key,
        layerId: layer.id,
        index: j,
        transform: p.transform,
        vars,
        stepIds: own.map((s) => s.id),
        labels: own.map((s) => toPlainText(s.label) || "Untitled step"),
        filler: own.length === 0,
        emit: applySlotTransform(p.transform, num(el.emitPoint[0], vars), num(el.emitPoint[1], vars)),
        pivot: [num(el.pivot[0], vars), num(el.pivot[1], vars)],
        cells,
      };
    });
    out.set(layer.id, { layer, slots });
  }
  return out;
}

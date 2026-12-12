/** Derived values every primitive receives, and condition evaluation. */
import type { Condition, SlotState } from "./schema";
import { clamp } from "./math";

export interface Step {
  id: string;
  label: string;
  done: boolean;
  weight?: number;
}

export interface Deadline {
  start: Date;
  end: Date;
}

export interface StepInfo {
  id: string;
  label: string;
  done: boolean;
  index: number;
  weight: number;
}

export interface Derived {
  /** 0–1, weighted by step weight (default 1). */
  progress: number;
  /** 0–1, share of the time between deadline start and end that has passed. */
  timeUsed: number;
  /** progress − timeUsed; negative means behind schedule. */
  pace: number;
  /** True when there is at least one step and all are done. */
  finale: boolean;
  doneCount: number;
  total: number;
  steps: StepInfo[];
  stepDone: Record<string, boolean>;
}

export function derive(steps: Step[], deadline: Deadline, now: Date): Derived {
  let totalW = 0, doneW = 0, doneCount = 0;
  const infos: StepInfo[] = [];
  const stepDone: Record<string, boolean> = {};
  steps.forEach((s, index) => {
    const w = typeof s.weight === "number" && Number.isFinite(s.weight) && s.weight > 0 ? s.weight : 1;
    totalW += w;
    if (s.done) { doneW += w; doneCount++; }
    infos.push({ id: s.id, label: s.label, done: s.done, index, weight: w });
    stepDone[s.id] = s.done;
  });
  const progress = totalW > 0 ? doneW / totalW : 0;
  const start = deadline.start.getTime(), end = deadline.end.getTime(), t = now.getTime();
  const span = end - start;
  const timeUsed = span > 0 ? clamp((t - start) / span, 0, 1) : t >= end ? 1 : 0;
  return {
    progress,
    timeUsed,
    pace: progress - timeUsed,
    finale: steps.length > 0 && doneCount === steps.length,
    doneCount,
    total: steps.length,
    steps: infos,
    stepDone,
  };
}

export interface SlotRuntimeState {
  key: string;
  stepIds: string[];
  doneCount: number;
  filler: boolean;
}

export function slotMatches(state: SlotState, slot: SlotRuntimeState | undefined): boolean {
  if (!slot) return false;
  const total = slot.stepIds.length;
  switch (state) {
    case "filler": return slot.filler;
    case "real": return !slot.filler;
    case "done": return !slot.filler && total > 0 && slot.doneCount === total;
    case "started": return !slot.filler && slot.doneCount > 0;
    case "undone": return !slot.filler && total > 0 && slot.doneCount === 0;
  }
}

const inRange = (v: number, r?: [number, number]) => !r || (v >= r[0] && v <= r[1]);

export function evaluateCondition(cond: Condition | undefined, d: Pick<Derived, "progress" | "timeUsed" | "pace" | "finale">, slot?: SlotRuntimeState): boolean {
  if (cond === undefined) return true;
  if (typeof cond === "string") {
    switch (cond) {
      case "always": return true;
      case "finale": return d.finale;
      case "notFinale": return !d.finale;
      default: return slotMatches(cond, slot);
    }
  }
  if (cond.slot && !slotMatches(cond.slot, slot)) return false;
  if (cond.finale !== undefined && cond.finale !== d.finale) return false;
  return inRange(d.progress, cond.progress) && inRange(d.timeUsed, cond.timeUsed) && inRange(d.pace, cond.pace);
}

/** Which steps each slot receives. */
export function assignSteps(stepCount: number, slotCount: number, mode: "spread" | "sequential"): number[][] {
  const out: number[][] = Array.from({ length: slotCount }, () => []);
  if (slotCount === 0) return out;
  if (stepCount <= slotCount) {
    for (let i = 0; i < stepCount; i++) {
      const j = mode === "sequential" ? i : Math.min(slotCount - 1, Math.floor(((i + 0.5) * slotCount) / stepCount));
      out[j].push(i);
    }
  } else {
    for (let j = 0; j < slotCount; j++) {
      const a = Math.floor((j * stepCount) / slotCount), b = Math.floor(((j + 1) * stepCount) / slotCount);
      for (let i = a; i < b; i++) out[j].push(i);
    }
  }
  return out;
}

/**
 * Everything a renderer may find in a visibility marker: a config Condition, or one of the
 * engine-generated forms — a cell owned by a step, or a link between two slots.
 */
export type WhenCond = Condition | { step: string } | { link: [string, string, string[]] };

export function evaluateWhen(
  c: WhenCond,
  d: Derived,
  slots: Map<string, SlotRuntimeState>,
  slotKey?: string,
): boolean {
  if (typeof c === "object" && "step" in c) return !!d.stepDone[c.step];
  if (typeof c === "object" && "link" in c) {
    const [a, b, between] = c.link;
    const done = (k: string) => slotMatches("done", slots.get(k));
    return done(a) && done(b) && between.every((k) => !done(k));
  }
  return evaluateCondition(c, d, slotKey ? slots.get(slotKey) : undefined);
}

/** Per-slot state the renderer needs, plus where each step's feedback should appear. */
export function slotStates(slots: { key: string; stepIds: string[]; filler: boolean; emit: [number, number] }[], d: Derived) {
  const states = new Map<string, SlotRuntimeState>();
  const stepTargets = new Map<string, { slotKey: string; emit: [number, number] }>();
  for (const s of slots) {
    states.set(s.key, { key: s.key, stepIds: s.stepIds, filler: s.filler, doneCount: s.stepIds.filter((id) => d.stepDone[id]).length });
    for (const id of s.stepIds) if (!stepTargets.has(id)) stepTargets.set(id, { slotKey: s.key, emit: s.emit });
  }
  return { states, stepTargets };
}

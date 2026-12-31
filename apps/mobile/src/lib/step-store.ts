/**
 * Optimistic step editing, framework-free so it can be unit-tested.
 * Every change shows immediately, then saves through @do-it/data. If a save fails, the change is
 * rolled back (only if nothing newer touched that step) and onError gets a friendly message.
 */
import { addStep, deleteStep, toggleStep, updateStep, type DoItClient, type Step } from "@do-it/data";

export type UiStep = Step & { pending?: boolean };

export interface StepOps {
  toggleStep: typeof toggleStep;
  updateStep: typeof updateStep;
  addStep: typeof addStep;
  deleteStep: typeof deleteStep;
}
const defaultOps: StepOps = { toggleStep, updateStep, addStep, deleteStep };

export interface StepStore {
  get(): UiStep[];
  subscribe(listener: () => void): () => void;
  reset(steps: Step[]): void;
  toggle(id: string, done: boolean): Promise<void>;
  syncDone(id: string): void;
  rename(id: string, label: string): Promise<void>;
  add(label: string): Promise<void>;
  remove(id: string): Promise<void>;
}

const messageOf = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

export function createStepStore(
  client: DoItClient,
  taskId: string,
  initial: Step[],
  onError: (message: string) => void,
  ops: StepOps = defaultOps,
): StepStore {
  let steps: UiStep[] = initial;
  const listeners = new Set<() => void>();
  const versions = new Map<string, number>();

  const set = (next: UiStep[]) => { steps = next; listeners.forEach((l) => l()); };
  const patch = (id: string, p: Partial<UiStep>) => set(steps.map((s) => (s.id === id ? { ...s, ...p } : s)));
  const bump = (id: string) => { const v = (versions.get(id) ?? 0) + 1; versions.set(id, v); return v; };
  const isLatest = (id: string, v: number) => versions.get(id) === v;

  return {
    get: () => steps,
    subscribe(l) { listeners.add(l); return () => { listeners.delete(l); }; },
    reset(next) { versions.clear(); set(next); },

    syncDone(id) {
      const step = steps.find((candidate) => candidate.id === id);
      if (step) {
        bump(id);
        patch(id, { done: true, completedAt: new Date().toISOString() });
      }
    },

    async toggle(id, done) {
      const step = steps.find((s) => s.id === id);
      if (!step || step.pending) return;
      const v = bump(id);
      patch(id, { done });
      try {
        const saved = await ops.toggleStep(client, id, done);
        if (isLatest(id, v)) patch(id, { completedAt: saved.completedAt });
      } catch (e) {
        if (isLatest(id, v)) patch(id, { done: !done });
        onError(messageOf(e, "Could not save that change."));
      }
    },

    async rename(id, label) {
      const before = steps.find((s) => s.id === id);
      const next = label.trim();
      if (!before || before.pending || !next || next === before.label) return;
      const v = bump(id);
      patch(id, { label: next });
      try {
        await ops.updateStep(client, id, { label: next });
      } catch (e) {
        if (isLatest(id, v)) patch(id, { label: before.label });
        onError(messageOf(e, "Could not rename the step."));
      }
    },

    async add(label) {
      const clean = label.trim();
      if (!clean) return;
      const tempId = `temp-${Math.random().toString(36).slice(2)}`;
      const last = steps[steps.length - 1];
      const position = last ? last.position + 1 : 0;
      set([...steps, { id: tempId, taskId, label: clean, position, weight: 1, done: false, completedAt: null, createdAt: new Date().toISOString(), pending: true }]);
      try {
        const saved = await ops.addStep(client, taskId, { label: clean, position });
        set(steps.map((s) => (s.id === tempId ? saved : s)));
      } catch (e) {
        set(steps.filter((s) => s.id !== tempId));
        onError(messageOf(e, "Could not add the step."));
      }
    },

    async remove(id) {
      const index = steps.findIndex((s) => s.id === id);
      if (index < 0 || steps[index].pending) return;
      const removed = steps[index];
      bump(id);
      set(steps.filter((s) => s.id !== id));
      try {
        await ops.deleteStep(client, id);
      } catch (e) {
        if (!steps.some((s) => s.id === id)) set([...steps.slice(0, index), removed, ...steps.slice(index)]);
        onError(messageOf(e, "Could not delete the step."));
      }
    },
  };
}

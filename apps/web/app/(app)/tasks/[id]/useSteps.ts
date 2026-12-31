"use client";
import { useCallback, useRef, useState } from "react";
import { addStep, deleteStep, reorderSteps, toggleStep, updateStep, type DoItClient, type Step } from "@do-it/data";

export type UiStep = Step & { pending?: boolean };

/**
 * Optimistic step editing: every change shows immediately, then saves. If a save fails the change
 * is rolled back (only if nothing newer touched the same step) and `onError` is called.
 */
export function useSteps(client: DoItClient, taskId: string, initial: Step[], onError: (message: string) => void) {
  const [steps, setSteps] = useState<UiStep[]>(initial);
  const version = useRef(new Map<string, number>());
  const stepsRef = useRef(steps);
  stepsRef.current = steps;

  const bump = (id: string) => {
    const v = (version.current.get(id) ?? 0) + 1;
    version.current.set(id, v);
    return v;
  };
  const isLatest = (id: string, v: number) => version.current.get(id) === v;
  const patch = (id: string, p: Partial<UiStep>) => setSteps((list) => list.map((s) => (s.id === id ? { ...s, ...p } : s)));
  const message = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

  const toggle = useCallback((id: string, done: boolean) => {
    const v = bump(id);
    patch(id, { done });
    toggleStep(client, id, done)
      .then((saved) => { if (isLatest(id, v)) patch(id, { completedAt: saved.completedAt }); })
      .catch((e) => {
        if (isLatest(id, v)) patch(id, { done: !done });
        onError(message(e, "Could not save that change."));
      });
  }, [client, onError]);

  const syncDone = useCallback((id: string) => {
    bump(id);
    patch(id, { done: true, completedAt: new Date().toISOString() });
  }, []);

  const rename = useCallback((id: string, label: string) => {
    const before = stepsRef.current.find((s) => s.id === id);
    const next = label.trim();
    if (!before || !next || next === before.label) { if (before && !next) patch(id, { label: before.label }); return; }
    const v = bump(id);
    patch(id, { label: next });
    updateStep(client, id, { label: next }).catch((e) => {
      if (isLatest(id, v)) patch(id, { label: before.label });
      onError(message(e, "Could not rename the step."));
    });
  }, [client, onError]);

  const add = useCallback((label: string) => {
    const clean = label.trim();
    if (!clean) return;
    const tempId = `temp-${Math.random().toString(36).slice(2)}`;
    const last = stepsRef.current[stepsRef.current.length - 1];
    const position = last ? last.position + 1 : 0;
    const temp: UiStep = { id: tempId, taskId, label: clean, position, weight: 1, done: false, completedAt: null, createdAt: new Date().toISOString(), pending: true };
    setSteps((list) => [...list, temp]);
    addStep(client, taskId, { label: clean, position })
      .then((saved) => setSteps((list) => list.map((s) => (s.id === tempId ? saved : s))))
      .catch((e) => {
        setSteps((list) => list.filter((s) => s.id !== tempId));
        onError(message(e, "Could not add the step."));
      });
  }, [client, taskId, onError]);

  const remove = useCallback((id: string) => {
    const list = stepsRef.current;
    const index = list.findIndex((s) => s.id === id);
    if (index < 0) return;
    const removed = list[index];
    bump(id);
    setSteps((l) => l.filter((s) => s.id !== id));
    deleteStep(client, id).catch((e) => {
      setSteps((l) => (l.some((s) => s.id === id) ? l : [...l.slice(0, index), removed, ...l.slice(index)]));
      onError(message(e, "Could not delete the step."));
    });
  }, [client, onError]);

  const move = useCallback((id: string, dir: -1 | 1) => {
    const list = stepsRef.current;
    const i = list.findIndex((s) => s.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= list.length) return;
    const before = list.map((s) => s.id);
    const next = list.slice();
    [next[i], next[j]] = [next[j], next[i]];
    const reindexed = next.map((s, k) => ({ ...s, position: k }));
    setSteps(reindexed);
    reorderSteps(client, taskId, reindexed.filter((s) => !s.pending).map((s) => s.id)).catch((e) => {
      setSteps((l) => before.map((bid) => l.find((s) => s.id === bid)).filter((s): s is UiStep => !!s).concat(l.filter((s) => !before.includes(s.id))));
      onError(message(e, "Could not reorder the steps."));
    });
  }, [client, taskId, onError]);

  return { steps, toggle, syncDone, rename, add, remove, move };
}

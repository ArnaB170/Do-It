import { useEffect, useRef, useSyncExternalStore } from "react";
import type { DoItClient, Step } from "@do-it/data";
import { createStepStore, type StepStore } from "./step-store";

/** React binding for the optimistic step store. */
export function useSteps(client: DoItClient, taskId: string, initial: Step[], onError: (m: string) => void) {
  const errorRef = useRef(onError);
  errorRef.current = onError;
  const storeRef = useRef<StepStore | null>(null);
  if (!storeRef.current) storeRef.current = createStepStore(client, taskId, initial, (m) => errorRef.current(m));
  const store = storeRef.current;

  // A fresh server copy (pull to refresh) replaces the local list.
  useEffect(() => { store.reset(initial); }, [initial, store]);

  const steps = useSyncExternalStore(store.subscribe, store.get, store.get);
  return { steps, toggle: store.toggle, syncDone: store.syncDone, rename: store.rename, add: store.add, remove: store.remove };
}

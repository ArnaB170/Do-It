import type { PlanItem } from "./types";

export const DEFAULT_STEP_MINUTES = 15;
export const MIN_ESTIMATE_MINUTES = 15;

/**
 * Effort estimate for one item, in minutes:
 * explicit `estimateMinutes` wins; otherwise `stepCount × 15` (min 15).
 * This mirrors the product decision: zero cognitive load — the user never has
 * to type a duration, the number falls out of the steps they already wrote.
 */
export function estimateMinutesOf(item: Pick<PlanItem, "estimateMinutes" | "stepCount">): number {
  if (typeof item.estimateMinutes === "number" && Number.isFinite(item.estimateMinutes) && item.estimateMinutes >= 1) {
    return item.estimateMinutes;
  }
  const steps = Number.isFinite(item.stepCount) && item.stepCount >= 0 ? item.stepCount : 0;
  return Math.max(MIN_ESTIMATE_MINUTES, steps * DEFAULT_STEP_MINUTES);
}

export function totalWorkMinutes(items: readonly Pick<PlanItem, "estimateMinutes" | "stepCount">[]): number {
  return items.reduce((sum, item) => sum + estimateMinutesOf(item), 0);
}

/** "90 min" · "7h" · "7.5h" — for reasons and the plain-text plan. */
export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const h = minutes / 60;
  return `${Math.round(h * 10) / 10}h`;
}
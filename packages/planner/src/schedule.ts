/**
 * Pure scheduling rules ("Jarvis").
 *
 * Everything here is deterministic and side-effect free so it can be unit-tested
 * and swapped out: the callers hand in the day's items and get blocks back.
 *
 * Model:
 *  1. Drop completed items.
 *  2. Order by priority: deadline (non-TBD, soonest first) → slipped days →
 *     weekly order. TBD items are schedulable but sort last.
 *  3. Suggest a block count unless the user picked one.
 *  4. Distribute items across blocks greedily, keeping each block's load balanced.
 *  5. Lay blocks out on the timeline, dodging fixed anchors, with a buffer after each.
 */
import { estimateMinutesOf, totalWorkMinutes, formatMinutes } from "./estimate";
import type { Anchor, BlockPlan, DayPlanInput, PlanItem } from "./types";

export const DEFAULT_WINDOW = { startMinutes: 9 * 60, endMinutes: 21 * 60 };
export const DEFAULT_BUFFER_MINUTES = 10;
export const DEFAULT_TARGET_BLOCK_MINUTES = 90;
export const DEFAULT_MAX_BLOCKS = 8;

/** "2026-12-28" + minutes-past-local-midnight → ISO timestamp on that local day. */
export function localDateToISO(date: string, minutes: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(y, m - 1, d, 0, 0, 0, 0);
  dt.setMinutes(dt.getMinutes() + minutes);
  return dt.toISOString();
}

/* ---------------------------------------------------------------- */
/* Priority                                                          */
/* ---------------------------------------------------------------- */

/** 0 = the item is due today and slipped most; larger = less urgent. */
function priorityScore(item: PlanItem, todayIso: string): number {
  if (item.deadlineTbd || !item.deadlineEnd) return 1_000_000 + (item.weeklyOrder ?? 0);
  const ms = new Date(item.deadlineEnd).getTime() - new Date(todayIso).getTime();
  const daysLeft = Math.max(0, ms / 86_400_000);
  // sooner deadline > more slipped days > earlier weekly order
  return Math.round(daysLeft * 10) - Math.min(item.slippedDays, 99) * 5 + (item.weeklyOrder ?? 0) * 0.01;
}

export function orderByPriority(items: readonly PlanItem[], todayIso: string): PlanItem[] {
  return [...items].sort((a, b) => priorityScore(a, todayIso) - priorityScore(b, todayIso));
}

/* ---------------------------------------------------------------- */
/* Block count suggestion                                            */
/* ---------------------------------------------------------------- */

export interface BlockCountSuggestion {
  count: number;
  reason: string;
}

export function suggestBlockCount(
  items: readonly PlanItem[],
  opts?: { targetBlockMinutes?: number; maxBlocks?: number; anchors?: Anchor[] },
): BlockCountSuggestion {
  const target = opts?.targetBlockMinutes ?? DEFAULT_TARGET_BLOCK_MINUTES;
  const max = opts?.maxBlocks ?? DEFAULT_MAX_BLOCKS;
  const total = totalWorkMinutes(items);
  const raw = Math.max(1, Math.ceil(total / target));
  const count = Math.min(raw, max);
  const anchors = opts?.anchors ?? [];
  const anchorNote = anchors.length === 1 ? `, one ${formatAnchor(anchors[0])} anchor` : anchors.length > 1 ? `, ${anchors.length} anchors` : "";
  const reason = `${count} ${count === 1 ? "block" : "blocks"} — ~${formatMinutes(total)} of work${anchorNote}.`;
  return { count, reason };
}

function formatAnchor(a: Anchor): string {
  return new Date(a.start).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

/* ---------------------------------------------------------------- */
/* Distribution                                                      */
/* ---------------------------------------------------------------- */

/**
 * Greedy balanced bin-packing: items already in priority order, each goes to
 * the block with the least work so far (ties → earliest). Priority order is
 * preserved within each block.
 */
export function distributeIntoBlocks(items: readonly PlanItem[], blockCount: number): PlanItem[][] {
  const blocks: PlanItem[][] = Array.from({ length: blockCount }, () => []);
  const loads = new Array<number>(blockCount).fill(0);
  for (const item of items) {
    let best = 0;
    for (let i = 1; i < blockCount; i++) if (loads[i] < loads[best]) best = i;
    blocks[best].push(item);
    loads[best] += estimateMinutesOf(item);
  }
  return blocks;
}

/* ---------------------------------------------------------------- */
/* Timeline layout                                                   */
/* ---------------------------------------------------------------- */

export function layoutBlocks(
  distributed: readonly (readonly PlanItem[])[],
  date: string,
  opts?: { window?: DayPlanInput["window"]; bufferMinutes?: number; anchors?: Anchor[] },
): BlockPlan[] {
  const window = { ...DEFAULT_WINDOW, ...opts?.window };
  const buffer = opts?.bufferMinutes ?? DEFAULT_BUFFER_MINUTES;
  const anchors = [...(opts?.anchors ?? [])]
    .map((a) => ({ start: minutesOfLocalDay(date, a.start), end: minutesOfLocalDay(date, a.end) }))
    .filter((a) => a.end > a.start)
    .sort((a, b) => a.start - b.start);

  let cursor = window.startMinutes;
  const plans: BlockPlan[] = [];

  distributed.forEach((blockItems, orderIndex) => {
    const workMinutes = blockItems.reduce((sum, i) => sum + estimateMinutesOf(i), 0);
    const duration = Math.max(workMinutes, 1);
    // Skip any anchor that overlaps the would-be span.
    for (const a of anchors) {
      if (cursor < a.end && cursor + duration > a.start) cursor = Math.max(cursor, a.end);
    }
    const start = cursor;
    const end = cursor + duration;
    cursor = end + buffer;
    plans.push({
      orderIndex,
      start: localDateToISO(date, start),
      end: localDateToISO(date, end),
      taskIds: blockItems.map((i) => i.id),
      titles: blockItems.map((i) => i.title),
      workMinutes,
    });
  });

  return plans;
}

/** Minutes-past-local-midnight of an ISO timestamp on the given local date. */
function minutesOfLocalDay(date: string, iso: string): number {
  const dt = new Date(iso);
  return dt.getHours() * 60 + dt.getMinutes();
}

/* ---------------------------------------------------------------- */
/* TBD + deferred detection                                          */
/* ---------------------------------------------------------------- */

export function partitionSpecial(items: readonly PlanItem[]): { tbd: PlanItem[]; scheduled: PlanItem[] } {
  const tbd: PlanItem[] = [];
  const scheduled: PlanItem[] = [];
  for (const item of items) {
    if (item.deadlineTbd) tbd.push(item);
    scheduled.push(item);
  }
  return { tbd, scheduled };
}
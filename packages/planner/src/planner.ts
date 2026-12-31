/**
 * RuleBasedDailyPlanner — the shipping Jarvis planning implementation.
 *
 * All "thinking" is deterministic heuristics (see schedule.ts). It implements
 * the `DailyPlanner` interface, so an LLM-backed planner can swap in later
 * without changing callers.
 */
import {
  distributeIntoBlocks,
  layoutBlocks,
  orderByPriority,
  partitionSpecial,
  suggestBlockCount,
  DEFAULT_BUFFER_MINUTES,
  DEFAULT_MAX_BLOCKS,
  DEFAULT_TARGET_BLOCK_MINUTES,
  DEFAULT_WINDOW,
} from "./schedule";
import type { BlockPlan, DailyPlan, DayPlanInput, DailyPlanner, PlanItem } from "./types";

export class RuleBasedDailyPlanner implements DailyPlanner {
  planDay(input: DayPlanInput): DailyPlan {
    const todayIso = localMidnightIso(input.date);
    const window = { ...DEFAULT_WINDOW, ...input.window };
    const bufferMinutes = input.bufferMinutes ?? DEFAULT_BUFFER_MINUTES;
    const targetBlockMinutes = input.targetBlockMinutes ?? DEFAULT_TARGET_BLOCK_MINUTES;
    const maxBlocks = input.maxBlocks ?? DEFAULT_MAX_BLOCKS;

    // 1. Drop what's already finished.
    const open = input.items.filter((i) => !i.completedAt);
    if (open.length === 0) {
      return {
        date: input.date,
        blocks: [],
        reason: "Nothing scheduled — that's okay. Enjoy the clear day.",
        tbdItems: [],
        deferred: [],
        plainText: `${input.date} — nothing scheduled today.`,
      };
    }

    // 2. Order by priority (deadline → slipped → weekly order).
    const ordered = orderByPriority(open, todayIso);

    // 3. Block count: the user's number always wins.
    const suggestion = suggestBlockCount(ordered, { targetBlockMinutes, maxBlocks, anchors: input.anchors });
    const count = Math.max(1, Math.min(maxBlocks, input.blockCount ?? suggestion.count));
    const reason = input.blockCount != null ? `You picked ${count} — ${suggestion.reason}` : suggestion.reason;

    // 4. Split work across blocks and lay them out on the timeline.
    const distributed = distributeIntoBlocks(ordered, count);
    const blocks = layoutBlocks(distributed, input.date, { window, bufferMinutes, anchors: input.anchors });

    // 5. Flag TBD items for the "needs a date" nag.
    const { tbd } = partitionSpecial(ordered);

    return {
      date: input.date,
      blocks,
      reason,
      tbdItems: tbd,
      deferred: [],
      plainText: renderPlan(input.date, blocks, ordered, reason, tbd),
    };
  }
}

export const createPlanner = (): DailyPlanner => new RuleBasedDailyPlanner();

/* ---------------------------------------------------------------- */
/* Rendering                                                         */
/* ---------------------------------------------------------------- */

export function renderPlan(
  date: string,
  blocks: BlockPlan[],
  items: readonly PlanItem[],
  reason: string,
  tbd: readonly PlanItem[],
): string {
  const lines: string[] = [`${date} — Day plan`];
  lines.push(reason);
  if (blocks.length === 0) {
    lines.push("No blocks today.");
  } else {
    for (const b of blocks) {
      const work = b.titles.length ? b.titles.join(", ") : "(no tasks)";
      lines.push(`  ${timeLabel(b.start)}–${timeLabel(b.end)}  Block ${b.orderIndex + 1}: ${work}`);
    }
  }
  const carried = items.filter((i) => i.slippedDays > 0);
  if (carried.length) lines.push(`Carried over: ${carried.map((i) => i.title).join(", ")}`);
  if (tbd.length) lines.push(`Needs a date: ${tbd.map((i) => i.title).join(", ")}`);
  return lines.join("\n");
}

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

function localMidnightIso(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y, m - 1, d).toISOString();
}
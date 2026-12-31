/**
 * Jarvis planning types.
 *
 * The planning layer is deliberately behind two small interfaces — `DailyPlanner`
 * and `WeeklyIntakeParser` — so a future LLM-backed implementation can swap in
 * without touching the callers or the scheduling math. The shipping default is
 * `RuleBasedDailyPlanner` / `RuleBasedWeeklyIntakeParser` (pure heuristics).
 */

/** One schedulable unit of work (a mini-task or a weekly main thing, mapped from a Do-It task). */
export interface PlanItem {
  id: string;
  title: string;
  /** Optional explicit estimate in minutes; falls back to steps × 15. */
  estimateMinutes?: number | null;
  /** Number of steps the task has (for the fallback estimate). */
  stepCount: number;
  /** ISO deadline end, or null when TBD. */
  deadlineEnd: string | null;
  deadlineTbd: boolean;
  isWeeklyMain: boolean;
  /** Days it already slipped (carry-over depth, 0 = planned for today). */
  slippedDays: number;
  /** Weekly list index, used as a tie-breaker. */
  weeklyOrder?: number;
  completedAt: string | null;
}

/** A fixed appointment that anchors the day around it. */
export interface Anchor {
  /** ISO start and end (same local day as the plan). */
  start: string;
  end: string;
  label?: string;
}

export interface DayWindow {
  /** Minutes from local midnight where the day can start. */
  startMinutes: number;
  /** Minutes from local midnight where the day should end. */
  endMinutes: number;
}

export interface DayPlanInput {
  /** Local calendar date, "YYYY-MM-DD". */
  date: string;
  /** Everything the app has assembled for today (carry-over + today's picks + weekly leftovers). */
  items: PlanItem[];
  anchors?: Anchor[];
  /**
   * The user's chosen block count. When set it always wins; when absent the
   * planner suggests one (the reason string explains it).
   */
  blockCount?: number | null;
  /** Working window; defaults to 9:00–21:00 local. */
  window?: DayWindow;
  /** Minutes of idle padding between blocks; defaults to 10. */
  bufferMinutes?: number;
  /** Target minutes of work per block for the suggestion; defaults to 90. */
  targetBlockMinutes?: number;
  /** Maximum blocks to suggest; defaults to 8. */
  maxBlocks?: number;
}

export interface BlockPlan {
  orderIndex: number;
  /** ISO start/end on the plan's date. */
  start: string;
  end: string;
  /** Mini-task ids in the order they should be done within the block. */
  taskIds: string[];
  /** Task titles for the plain-text plan. */
  titles: string[];
  /** Total estimated minutes of work in the block. */
  workMinutes: number;
}

export interface DailyPlan {
  date: string;
  blocks: BlockPlan[];
  /** The one-line reason for the suggested block count (or yours). */
  reason: string;
  /** Items with deadline_tbd — surfaced as the "needs a date" nag. */
  tbdItems: PlanItem[];
  /** Items that couldn't be fitted and should be asked about ("tomorrow or another day?"). */
  deferred: PlanItem[];
  /** Plain-text rendering of the whole plan. */
  plainText: string;
}

export interface DailyPlanner {
  planDay(input: DayPlanInput): DailyPlan;
}

/* ------------------------------------------------------------------------ */
/* Weekly intake                                                            */
/* ------------------------------------------------------------------------ */

export interface WeeklyMainThing {
  title: string;
  /** Optional relative or absolute day: "2026-12-29" or a weekday (0=Mon…6=Sun). */
  day?: string | number;
  /** Optional ISO date or weekday when it is due; null when unknown. */
  due?: string | number | null;
  /** Whether the deadline is not yet known; the app nags until a date is set. */
  deadlineTbd?: boolean;
  /** Optional effort in minutes; planner falls back to steps × 15. */
  estimateMinutes?: number | null;
  /** Hard deadline? Surfaces sooner in daily suggestions. */
  hardDeadline?: boolean;
}

export interface WeeklyIntakeAnswer {
  /** Monday of the week, "YYYY-MM-DD". */
  weekStart: string;
  mainThings: WeeklyMainThing[];
  /** Fixed appointments this week ("anchor" list; used by day planning when they fall on that day). */
  anchors?: Array<{ day: string | number; start: string; end: string; label?: string }>;
}

export interface WeeklyPlan {
  weekStart: string;
  /** Ordered main-things list (titles + optional day/deadline), ready to store as tasks. */
  items: WeeklyMainThing[];
  /** Human summary line for confirmation, e.g. "3 main things · 1 without a date". */
  summary: string;
}

export interface WeeklyIntakeParser {
  parseWeekly(answer: WeeklyIntakeAnswer): WeeklyPlan;
}
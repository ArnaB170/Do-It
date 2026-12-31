# @do-it/planner

The **Jarvis** planning layer: it does all the scheduling "thinking" so the user only ever answers questions and picks a block count.

## The decision in one line

**Rule-based heuristics.** The planner is pure and deterministic — no network, no model keys, fully testable. It implements two small interfaces (`DailyPlanner`, `WeeklyIntakeParser`) so an LLM-backed implementation could swap in later without touching callers or the scheduling math. There is no extra column or table for predictions; everything the planner needs already exists.

## What it does

- **Turns tasks into work estimates** — `estimateMinutesOf(task)`: an explicit `estimate_minutes` wins, otherwise `stepCount × 15` (min 15). Zero cognitive load: the user never types a duration.
- **Orders by priority** — `orderByPriority`: soonest deadline first, then how many days it slipped (carry-over), then weekly order. TBD items are schedulable but sort last.
- **Suggests a block count** — `suggestBlockCount`: total work ÷ ~90 min per block, capped, with a one-line reason like "4 blocks — ~7h of work, one 2pm anchor."
- **Sizes and lays out blocks** — `layoutBlocks`: blocks are sized to the day's work (not a fixed length), placed on the timeline from the window start, skipping fixed anchors, with a buffer between blocks.
- **Renders a plain-text day plan** — `renderPlan`: a short human plan the UI can show verbatim, plus the "Carried over:" and "Needs a date:" lines.

## Rule-based vs LLM — documented swap points

| Interface | Ships | Could swap to |
|---|---|---|
| `DailyPlanner.planDay(input)` | `RuleBasedDailyPlanner` | An LLM planner that reads the same `DayPlanInput` and returns the same `DailyPlan`. |
| `WeeklyIntakeParser.parseWeekly(answer)` | `RuleBasedWeeklyIntakeParser` | An LLM parser that reads free-text weekly answers (e.g. "pay rent, gift tbd") into `WeeklyPlan`. |

The current intake is **structured** (questions with pickers) because there is no LLM in the loop. If a caller later configures an LLM, parsing free text is a drop-in: nothing on the data or UI side changes shape.

## Conventions

- Same rules as `@do-it/data`: plain TypeScript + Zod types, no React/Next/DOM, so web and Expo share it.
- Every function is pure where it can be; `planDay` only reads its input and returns a `DailyPlan` — persisting blocks is `@do-it/data`'s job.
- Adapters (`fromTaskSummary`, `fromUnfinishedTask`, `fromWeeklyTask`) map `@do-it/data` rows into `PlanItem`s so callers never assemble them by hand.

## Tests

`pnpm --filter @do-it/planner test` covers estimates, priority ordering, block-count suggestions, distribution, anchor skipping in the timeline, the end-to-end `planDay`, weekly intake normalization, and the adapters.
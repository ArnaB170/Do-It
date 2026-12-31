# @do-it/data

Typed data access for Do-It tasks, steps and the Jarvis planning layer, built on `@supabase/supabase-js`. It contains no React, Next.js or DOM code, so the Expo app can reuse it unchanged. Every function takes the Supabase client as its first argument:

```ts
import { createTask, getTask, toggleStep, createBlock, startPomodoro } from "@do-it/data";

const id = await createTask(client, { title: "Launch", deadlineEnd: new Date("2026-12-20T18:00"), themeId: "bonsai", steps: [{ label: "Outline" }] });
const task = await getTask(client, id);              // Task with ordered steps, or null
await toggleStep(client, task!.steps[0].id, true);
const blockId = await createBlock(client, { date: "2026-12-28", startAt: "2026-12-28T09:00", endAt: "2026-12-28T10:30", taskIds: [id] });
await startPomodoro(client, { taskId: id, targetEndAt: "2026-12-28T09:25", durationSeconds: 1500 });
```

| Function | Notes |
|---|---|
| `getTasks(client)` | Summaries with `progress` (weighted), `doneCount`, `stepCount`; soonest deadline first |
| `getTask(client, id)` | Task and its steps ordered by `position`; `null` if missing or not yours |
| `createTask(client, input)` | Validates input (`validateNewTask`), then calls `create_task_with_steps` (one transaction). Pass `deadlineTbd`, `isWeeklyMain` or `estimateMinutes` to create weekly/TBD items |
| `updateTask(client, id, patch)` / `deleteTask(client, id)` | `patch` accepts `deadlineTbd`, `isWeeklyMain`, `estimateMinutes` |
| `addStep`, `updateStep`, `toggleStep`, `reorderSteps`, `deleteStep` | `reorderSteps(client, taskId, orderedIds)` |
| `getProfile`, `updateProfile` | |
| `getBlocksForDate(client, date)` | The day's blocks, ordered (`date` is a local `YYYY-MM-DD` string) |
| `getBlockWithTasks(client, blockId)` | A block with its ordered mini-tasks (summaries with progress) |
| `createBlock(client, input)` | Validates date/times, calls `create_block_with_tasks` (block + tasks in one transaction) |
| `updateBlock(client, id, patch)` | Fetches current times when only one side changes |
| `setCurrentTask(client, blockId, taskId?)` | Marks "Do this now" on a block (the time slot's focus task) |
| `addTaskToBlock`, `removeTaskFromBlock`, `reorderBlockTasks` | Attach/detach/reorder mini-tasks |
| `startPomodoro(client, input)` | Opens a focus/break session; validates duration and phase |
| `completePomodoro(client, id)` / `getActivePomodoro(client)` / `getPomodoroHistory(client, taskId)` | Session lifecycle + planner feedback |
| `getWeeklyMainItems(client, weekStart)` | Weekly headline items flagged `is_weekly_main` in that week |
| `setDeadlineTbd(client, taskId, bool)` | Flip the "needs a date" flag that drives the daily nag |
| `getUnfinishedFromPreviousDays(client, today)` | Open tasks whose block started before `today` (carry-over candidates) |
| `toDateString(date)` | Local `YYYY-MM-DD` for "today" lookups |

Failures throw `DataError`, which carries a message safe to show users and the Postgres `code`. Row Level Security in the database is the real access control.

**Scheduling:** the Jarvis planning service lives in `@do-it/planner`; this package only reads and writes the blocks/pomodoros it produces.

**Types:** `src/database.types.ts` matches `supabase gen types typescript` output for the migrations in `/supabase`. After a schema change, regenerate it with `pnpm --filter @do-it/data gen:types` (needs the Supabase CLI and a linked project).

**Tests:** `pnpm --filter @do-it/data test` covers the mappers and validation, uses a fake client to check the query shapes, and runs a purity check that allows only `@supabase/supabase-js` imports and no browser globals.

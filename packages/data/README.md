# @do-it/data

Typed data access for Do-It tasks and steps, built on `@supabase/supabase-js`. It contains no React, Next.js or DOM code, so the Expo app can reuse it unchanged. Every function takes the Supabase client as its first argument:

```ts
import { createTask, getTask, toggleStep } from "@do-it/data";

const id = await createTask(client, { title: "Launch", deadlineEnd: new Date("2026-12-20T18:00"), themeId: "bonsai", steps: [{ label: "Outline" }] });
const task = await getTask(client, id);              // Task with ordered steps, or null
await toggleStep(client, task!.steps[0].id, true);
```

| Function | Notes |
|---|---|
| `getTasks(client)` | Summaries with `progress` (weighted), `doneCount`, `stepCount`; soonest deadline first |
| `getTask(client, id)` | Task and its steps ordered by `position`; `null` if missing or not yours |
| `createTask(client, input)` | Validates input (`validateNewTask`), then calls `create_task_with_steps` (one transaction) |
| `updateTask(client, id, patch)` / `deleteTask(client, id)` | |
| `addStep`, `updateStep`, `toggleStep`, `reorderSteps`, `deleteStep` | `reorderSteps(client, taskId, orderedIds)` |
| `getProfile`, `updateProfile` | |

Failures throw `DataError`, which carries a message safe to show users and the Postgres `code`. Row Level Security in the database is the real access control.

**Types:** `src/database.types.ts` matches `supabase gen types typescript` output for the migrations in `/supabase`. After a schema change, regenerate it with `pnpm --filter @do-it/data gen:types` (needs the Supabase CLI and a linked project).

**Tests:** `pnpm --filter @do-it/data test` covers the mappers and validation, uses a fake client to check the query shapes, and runs a purity check that allows only `@supabase/supabase-js` imports and no browser globals.

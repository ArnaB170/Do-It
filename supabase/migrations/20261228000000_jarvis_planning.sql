-- Jarvis planning: weekly main items, daily blocks, pomodoro sessions
-- Follows the conventions of the init migration: RLS everywhere, user-scoped,
-- security-invoker RPCs with explicit grants, and triggers for touch/stamp.

-- ---------------------------------------------------------------------------
-- tasks: new planning columns
-- ---------------------------------------------------------------------------
alter table public.tasks add column deadline_tbd boolean not null default false;
alter table public.tasks add column is_weekly_main boolean not null default false;
alter table public.tasks add column estimate_minutes integer;

alter table public.tasks add constraint tasks_estimate_minutes_check
  check (estimate_minutes is null or (estimate_minutes between 1 and 10000));

-- ---------------------------------------------------------------------------
-- blocks
-- ---------------------------------------------------------------------------
create table public.blocks (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date            date not null,
  start_at        timestamptz not null,
  end_at          timestamptz not null,
  order_index     integer not null default 0,
  current_task_id uuid references public.tasks (id) on delete set null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  constraint blocks_time_order check (end_at > start_at)
);

create index blocks_user_date_idx on public.blocks (user_id, date, order_index);

alter table public.blocks enable row level security;

create policy "blocks: read own"
  on public.blocks for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "blocks: insert own"
  on public.blocks for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "blocks: update own"
  on public.blocks for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "blocks: delete own"
  on public.blocks for delete to authenticated
  using ((select auth.uid()) = user_id);

create trigger blocks_touch_updated_at
  before update on public.blocks
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- block_tasks
-- ---------------------------------------------------------------------------
create table public.block_tasks (
  block_id    uuid not null references public.blocks (id) on delete cascade,
  task_id     uuid not null references public.tasks (id) on delete cascade,
  order_index integer not null default 0,
  primary key (block_id, task_id)
);

create index block_tasks_task_id_idx on public.block_tasks (task_id);

alter table public.block_tasks enable row level security;

-- A block_task is visible and separable only through the owning user's block ...
create policy "block_tasks: read own"
  on public.block_tasks for select to authenticated
  using (exists (
    select 1 from public.blocks b
    where b.id = block_tasks.block_id and b.user_id = (select auth.uid())
  ));

-- A block_task is only writable by the owner of both the block and the task.
create policy "block_tasks: insert own"
  on public.block_tasks for insert to authenticated
  with check (exists (
    select 1 from public.blocks b
    where b.id = block_tasks.block_id and b.user_id = (select auth.uid())
  ) and exists (
    select 1 from public.tasks t
    where t.id = block_tasks.task_id and t.user_id = (select auth.uid())
  ));

create policy "block_tasks: update own"
  on public.block_tasks for update to authenticated
  using (exists (
    select 1 from public.blocks b
    where b.id = block_tasks.block_id and b.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.blocks b
    where b.id = block_tasks.block_id and b.user_id = (select auth.uid())
  ) and exists (
    select 1 from public.tasks t
    where t.id = block_tasks.task_id and t.user_id = (select auth.uid())
  ));

create policy "block_tasks: delete own"
  on public.block_tasks for delete to authenticated
  using (exists (
    select 1 from public.blocks b
    where b.id = block_tasks.block_id and b.user_id = (select auth.uid())
  ));

-- ---------------------------------------------------------------------------
-- pomodoro_sessions
-- ---------------------------------------------------------------------------
create table public.pomodoro_sessions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  task_id          uuid references public.tasks (id) on delete set null,
  block_id         uuid references public.blocks (id) on delete set null,
  started_at       timestamptz not null default now(),
  target_end_at    timestamptz not null,
  completed_at     timestamptz,
  duration_seconds integer not null check (duration_seconds > 0),
  phase            text not null default 'focus' check (phase in ('focus', 'break')),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint pomodoro_time_order check (target_end_at > started_at)
);

create index pomodoro_sessions_user_started_idx on public.pomodoro_sessions (user_id, started_at);

alter table public.pomodoro_sessions enable row level security;

create policy "pomodoro_sessions: read own"
  on public.pomodoro_sessions for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "pomodoro_sessions: insert own"
  on public.pomodoro_sessions for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "pomodoro_sessions: update own"
  on public.pomodoro_sessions for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "pomodoro_sessions: delete own"
  on public.pomodoro_sessions for delete to authenticated
  using ((select auth.uid()) = user_id);

create trigger pomodoro_sessions_touch_updated_at
  before update on public.pomodoro_sessions
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- RPCs (security invoker: RLS still applies)
-- ---------------------------------------------------------------------------

-- create_task_with_steps is redefined here with the Jarvis columns
-- (deadline_tbd, is_weekly_main, estimate_minutes). The init migration's
-- version had (title, deadline_start, deadline_end, theme_id, steps).
drop function if exists public.create_task_with_steps(text, timestamptz, timestamptz, text, jsonb);

-- Create a task and its steps in one transaction.
-- p_steps: [{ "label": "…", "weight": 1 }, …] in display order.
create function public.create_task_with_steps(
  p_title text,
  p_deadline_start timestamptz,
  p_deadline_end timestamptz,
  p_theme_id text,
  p_steps jsonb,
  p_deadline_tbd boolean default false,
  p_is_weekly_main boolean default false,
  p_estimate_minutes integer default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if jsonb_typeof(p_steps) is distinct from 'array' or jsonb_array_length(p_steps) = 0 then
    raise exception 'a task needs at least one step';
  end if;
  if jsonb_array_length(p_steps) > 100 then
    raise exception 'a task can have at most 100 steps';
  end if;
  -- p_deadline_tbd: the caller may pass a far-future placeholder deadline_end;
  -- the flag is what marks it as "date still TBA" until the user picks one.

  insert into public.tasks (title, deadline_start, deadline_end, theme_id, deadline_tbd, is_weekly_main, estimate_minutes)
  values (
    btrim(p_title),
    coalesce(p_deadline_start, now()),
    p_deadline_end,
    p_theme_id,
    coalesce(p_deadline_tbd, false),
    coalesce(p_is_weekly_main, false),
    p_estimate_minutes
  )
  returning id into new_id;

  insert into public.steps (task_id, label, weight, position)
  select new_id,
         btrim(s.value ->> 'label'),
         coalesce((s.value ->> 'weight')::numeric, 1),
         (s.ordinality - 1)::int
    from jsonb_array_elements(p_steps) with ordinality as s(value, ordinality);

  return new_id;
end;
$$;

-- Set step order from an array of step ids (index = new position).
create function public.reorder_steps(p_task_id uuid, p_step_ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.steps s
     set position = o.ord - 1
    from unnest(p_step_ids) with ordinality as o(id, ord)
   where s.id = o.id
     and s.task_id = p_task_id;
$$;

grant execute on function public.create_task_with_steps(text, timestamptz, timestamptz, text, jsonb, boolean, boolean, integer) to authenticated;
revoke execute on function public.create_task_with_steps(text, timestamptz, timestamptz, text, jsonb, boolean, boolean, integer) from anon, public;

-- Create a block and attach its mini-tasks in one transaction.
-- p_task_ids: ids of tasks the user owns (RLS rejects others).
create function public.create_block_with_tasks(
  p_date date,
  p_start_at timestamptz,
  p_end_at timestamptz,
  p_order_index integer,
  p_task_ids uuid[]
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_id uuid;
begin
  if p_task_ids is not null and cardinality(p_task_ids) > 50 then
    raise exception 'a block can hold at most 50 tasks';
  end if;

  insert into public.blocks (date, start_at, end_at, order_index)
  values (p_date, p_start_at, p_end_at, coalesce(p_order_index, 0))
  returning id into new_id;

  if p_task_ids is not null then
    insert into public.block_tasks (block_id, task_id, order_index)
    select new_id, t.id, (t.ordinality - 1)::int
      from unnest(p_task_ids) with ordinality as t(id, ordinality);
  end if;

  return new_id;
end;
$$;

-- Set the block's current (Do this now) task. Null clears it.
create function public.set_block_current_task(p_block_id uuid, p_task_id uuid)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  update public.blocks
     set current_task_id = p_task_id
   where id = p_block_id
     and (p_task_id is null or exists (
           select 1 from public.block_tasks bt
           where bt.block_id = p_block_id and bt.task_id = p_task_id
         ));
end;
$$;

-- Set block_task order from an array of task ids (index = new position).
create function public.reorder_block_tasks(p_block_id uuid, p_task_ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.block_tasks bt
     set order_index = o.ord - 1
    from unnest(p_task_ids) with ordinality as o(id, ord)
   where bt.block_id = p_block_id
     and bt.task_id = o.id;
$$;

grant execute on function public.create_block_with_tasks(date, timestamptz, timestamptz, integer, uuid[]) to authenticated;
grant execute on function public.set_block_current_task(uuid, uuid) to authenticated;
grant execute on function public.reorder_block_tasks(uuid, uuid[]) to authenticated;
revoke execute on function public.create_block_with_tasks(date, timestamptz, timestamptz, integer, uuid[]) from anon, public;
revoke execute on function public.set_block_current_task(uuid, uuid) from anon, public;
revoke execute on function public.reorder_block_tasks(uuid, uuid[]) from anon, public;
-- Behaviour tests for the migrations (RLS isolation, triggers, RPCs).
-- Run with supabase/tests/run-local.sh (plain Postgres + auth stub). Any failed check raises.
\set ON_ERROR_STOP on

insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'alice@example.com', '{}'),
  ('00000000-0000-0000-0000-00000000000b', 'bob@example.com', '{"display_name":"Bobby"}');

do $$ begin
  assert (select count(*) from public.profiles) = 2, 'signup trigger creates profiles';
  assert (select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000000a') = 'alice', 'display name from email';
  assert (select display_name from public.profiles where id = '00000000-0000-0000-0000-00000000000b') = 'Bobby', 'display name from metadata';
end $$;

-- ---- as Alice ----
set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000a', false);

select public.create_task_with_steps('Launch portfolio', now(), now() + interval '7 days', 'constellation',
  '[{"label":"Outline"},{"label":"Write copy","weight":2},{"label":"Deploy"}]'::jsonb) as alice_task \gset

do $$ begin
  assert (select count(*) from public.tasks) = 1, 'alice sees her task';
  assert (select count(*) from public.steps) = 3, 'steps inserted';
  assert (select string_agg(label, ',' order by position) from public.steps) = 'Outline,Write copy,Deploy', 'step order';
  assert (select weight from public.steps where label = 'Write copy') = 2, 'weight kept';
end $$;

-- completing all steps stamps completion; unticking clears it
update public.steps set done = true;
do $$ begin
  assert (select count(*) from public.steps where completed_at is null) = 0, 'steps.completed_at stamped';
  assert (select completed_at from public.tasks) is not null, 'task completed when all steps done';
end $$;
update public.steps set done = false where label = 'Deploy';
do $$ begin
  assert (select completed_at from public.steps where label = 'Deploy') is null, 'step completed_at cleared';
  assert (select completed_at from public.tasks) is null, 'task reopened';
end $$;

-- reorder
select public.reorder_steps(:'alice_task', array(select id from public.steps order by position desc));
do $$ begin
  assert (select string_agg(label, ',' order by position) from public.steps) = 'Deploy,Write copy,Outline', 'reorder works';
end $$;

-- invalid input is rejected
do $$ begin
  begin
    perform public.create_task_with_steps('x', now(), now() + interval '1 day', 'bonsai', '[]'::jsonb);
    raise exception 'empty steps should fail';
  exception when raise_exception then
    if sqlerrm = 'empty steps should fail' then raise; end if;
  end;
  begin
    insert into public.tasks (title, deadline_end, theme_id) values ('x', now() + interval '1 day', 'not-a-theme');
    raise exception 'bad theme should fail';
  exception when check_violation then null;
  end;
  begin
    insert into public.tasks (title, deadline_start, deadline_end) values ('x', now(), now() - interval '1 day');
    raise exception 'deadline order should fail';
  exception when check_violation then null;
  end;
end $$;

-- ---- Jarvis: blocks, block_tasks, pomodoro, weekly flags ----
select public.create_task_with_steps('Weekly main thing', now(), now() + interval '3 days', 'bonsai',
  '[{"label":"a"},{"label":"b"}]'::jsonb, false, true, 45) as weekly_task \gset

select public.create_task_with_steps('Mini task', now(), now() + interval '1 day', 'constellation',
  '[{"label":"step"}]'::jsonb, true, false, null) as mini_task \gset

select public.create_block_with_tasks(
  (now() at time zone 'utc')::date,
  now(),
  now() + interval '2 hours',
  0,
  array[:'weekly_task', :'mini_task']::uuid[]
) as block_id \gset

do $$ begin
  assert (select count(*) from public.blocks) = 1, 'block created';
  assert (select count(*) from public.block_tasks) = 2, 'block tasks attached';
  assert (select order_index from public.block_tasks where task_id = (select id from public.tasks where title = 'Mini task')) = 1, 'task order kept';
  assert (select deadline_tbd from public.tasks where title = 'Mini task') = true, 'deadline_tbd flag';
  assert (select is_weekly_main from public.tasks where title = 'Weekly main thing') = true, 'is_weekly_main flag';
  assert (select estimate_minutes from public.tasks where title = 'Weekly main thing') = 45, 'estimate kept';
end $$;

select public.set_block_current_task(:'block_id', :'mini_task');
do $$ begin
  assert (select current_task_id from public.blocks) = (select id from public.tasks where title = 'Mini task'), 'current task set';
end $$;

insert into public.pomodoro_sessions (task_id, block_id, target_end_at, duration_seconds)
values ((select id from public.tasks where title = 'Mini task'), (select id from public.blocks), now() + interval '25 minutes', 1500);
do $$ begin
  assert (select count(*) from public.pomodoro_sessions) = 1, 'pomodoro session';
  assert (select phase from public.pomodoro_sessions) = 'focus', 'default phase';
end $$;

-- Finishing a focus session advances only the first undone step, once.
insert into public.pomodoro_sessions (task_id, target_end_at, duration_seconds)
values (:'weekly_task', now() - interval '1 minute', 1)
returning id as completed_focus_id \gset
do $$
declare
  session_id uuid;
  completed_id uuid;
  next_id uuid;
  repeated_completed_id uuid;
  repeated_next_id uuid;
  v_task_id uuid;
begin
  select t.id into v_task_id from public.tasks t where t.title = 'Weekly main thing';
  select p.id into session_id from public.pomodoro_sessions p where p.task_id = v_task_id and p.duration_seconds = 1;
  assert session_id is not null, 'test focus session exists';
  select completed_step_id, next_step_id into completed_id, next_id
    from public.finish_pomodoro_and_advance(session_id);
  assert (select done from public.steps where id = completed_id) = true, 'pomodoro completes the first undone step';
  assert (select label from public.steps where id = completed_id) = 'a', 'pomodoro advances in step order';
  assert (select label from public.steps where id = next_id) = 'b', 'pomodoro returns the next undone step';
  assert (select completed_step_id from public.pomodoro_sessions where id = session_id) = completed_id, 'completed step is recorded on the session';
  select completed_step_id, next_step_id into repeated_completed_id, repeated_next_id
    from public.finish_pomodoro_and_advance(session_id);
  assert (select count(*) from public.steps s where s.task_id = v_task_id and s.done) = 1, 'retrying finish does not advance a second step';
  assert repeated_completed_id = completed_id, 'retry returns the original completed step';
end $$;

-- blocks stay user-scoped: Bob sees none of this and cannot attach to Alice's block
-- ---- as Bob ----
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin
  assert (select count(*) from public.tasks) = 0, 'bob cannot see alice''s tasks';
  assert (select count(*) from public.steps) = 0, 'bob cannot see alice''s steps';
  assert (select count(*) from public.profiles) = 1, 'bob sees only his profile';
  assert (select count(*) from public.blocks) = 0, 'bob cannot see alice''s blocks';
  assert (select count(*) from public.block_tasks) = 0, 'bob cannot see alice''s block tasks';
  assert (select count(*) from public.pomodoro_sessions) = 0, 'bob cannot see alice''s pomodoros';
end $$;

-- Bob cannot write into Alice's task, nor take ownership of rows
do $$
declare alice_task uuid;
begin
  reset role;
  select id into alice_task from public.tasks limit 1;
  set role authenticated;
  begin
    insert into public.steps (task_id, label) values (alice_task, 'sneaky');
    raise exception 'bob inserted a step into alice''s task';
  exception when insufficient_privilege then null;
  end;
  update public.steps set done = true where task_id = alice_task;
  delete from public.tasks where id = alice_task;
  begin
    insert into public.tasks (user_id, title, deadline_end) values ('00000000-0000-0000-0000-00000000000a', 'forged', now() + interval '1 day');
    raise exception 'bob created a task for alice';
  exception when insufficient_privilege then null;
  end;
  perform public.reorder_steps(alice_task, array[]::uuid[]);
  begin
    perform public.create_block_with_tasks((now() at time zone 'utc')::date, now(), now() + interval '1 hour', 0, array[alice_task]::uuid[]);
    raise exception 'bob created a block in alice''s data';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
do $$ begin
  assert (select count(*) from public.tasks) = 3, 'alice''s tasks survived bob';
  assert (select count(*) from public.steps where done) = 3, 'bob changed nothing';
  assert (select count(*) from public.steps where label = 'sneaky') = 0, 'no sneaky step';
  assert (select count(*) from public.blocks) = 1, 'no extra block created';
end $$;

-- anonymous users see nothing and cannot call RPCs
set role anon;
select set_config('request.jwt.claim.sub', '', false);
do $$ begin
  assert (select count(*) from public.tasks) = 0, 'anon sees no tasks';
end $$;
do $$ begin
  begin
    perform public.create_task_with_steps('x', now(), now() + interval '1 day', 'bonsai', '[{"label":"a"}]'::jsonb);
    raise exception 'anon called rpc';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.create_block_with_tasks((now() at time zone 'utc')::date, now(), now() + interval '1 hour', 0, array[]::uuid[]);
    raise exception 'anon called create_block_with_tasks';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.set_block_current_task(gen_random_uuid(), gen_random_uuid());
    raise exception 'anon called set_block_current_task';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.finish_pomodoro_and_advance(gen_random_uuid());
    raise exception 'anon called finish_pomodoro_and_advance';
  exception when insufficient_privilege then null;
  end;
end $$;
reset role;

-- deleting a user removes their data
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  assert (select count(*) from public.tasks) = 0 and (select count(*) from public.steps) = 0, 'cascade on user delete';
end $$;

select 'ALL RLS/TRIGGER/RPC CHECKS PASSED' as result;

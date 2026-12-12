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

-- ---- as Bob ----
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-00000000000b', false);
do $$ begin
  assert (select count(*) from public.tasks) = 0, 'bob cannot see alice''s tasks';
  assert (select count(*) from public.steps) = 0, 'bob cannot see alice''s steps';
  assert (select count(*) from public.profiles) = 1, 'bob sees only his profile';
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
end $$;

reset role;
do $$ begin
  assert (select count(*) from public.tasks) = 1, 'alice''s task survived bob';
  assert (select count(*) from public.steps where done) = 2, 'bob changed nothing';
  assert (select count(*) from public.steps where label = 'sneaky') = 0, 'no sneaky step';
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
end $$;
reset role;

-- deleting a user removes their data
delete from auth.users where id = '00000000-0000-0000-0000-00000000000a';
do $$ begin
  assert (select count(*) from public.tasks) = 0 and (select count(*) from public.steps) = 0, 'cascade on user delete';
end $$;

select 'ALL RLS/TRIGGER/RPC CHECKS PASSED' as result;

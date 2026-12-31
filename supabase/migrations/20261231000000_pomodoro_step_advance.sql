-- Finishing a focus session advances exactly one step for its task.
-- Keeping both writes in one security-invoker transaction prevents the timer UI
-- from completing a session without advancing the task (or advancing twice).
alter table public.pomodoro_sessions
  add column completed_step_id uuid references public.steps (id) on delete set null;

create function public.finish_pomodoro_and_advance(
  p_session_id uuid
)
returns table (completed_step_id uuid, next_step_id uuid)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  session_row public.pomodoro_sessions%rowtype;
  chosen_step_id uuid;
begin
  select * into session_row
    from public.pomodoro_sessions
   where id = p_session_id
   for update;

  if not found then
    raise exception 'Pomodoro session not found';
  end if;

  if session_row.completed_at is null and now() < session_row.target_end_at then
    raise exception 'Pomodoro session has not reached its target end time';
  end if;

  update public.pomodoro_sessions
     set completed_at = coalesce(session_row.completed_at, now())
   where id = p_session_id;

  if session_row.completed_at is null
     and session_row.phase = 'focus'
     and session_row.task_id is not null then
    select s.id into chosen_step_id
      from public.steps s
     where s.task_id = session_row.task_id
       and not s.done
     order by s.position
     limit 1
     for update;

    if chosen_step_id is not null then
      update public.steps
         set done = true
       where id = chosen_step_id;
      update public.pomodoro_sessions
         set completed_step_id = chosen_step_id
       where id = p_session_id;
      completed_step_id := chosen_step_id;
    end if;

    select s.id into next_step_id
      from public.steps s
     where s.task_id = session_row.task_id
       and not s.done
     order by s.position
     limit 1;
  end if;

  if session_row.completed_at is not null then
    completed_step_id := session_row.completed_step_id;
    if completed_step_id is not null then
      select s.id into next_step_id
        from public.steps s
       where s.task_id = session_row.task_id
         and not s.done
       order by s.position
       limit 1;
    end if;
  end if;

  return next;
end;
$$;

grant execute on function public.finish_pomodoro_and_advance(uuid) to authenticated;
revoke execute on function public.finish_pomodoro_and_advance(uuid) from anon, public;

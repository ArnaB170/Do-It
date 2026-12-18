-- Allow the Naruto vs Pain theme in public.tasks
alter table public.tasks drop constraint if exists tasks_theme_id_check;
alter table public.tasks add constraint tasks_theme_id_check
  check (theme_id in ('bonsai', 'night-skyline', 'potion-jar', 'constellation', 'naruto-pain'));

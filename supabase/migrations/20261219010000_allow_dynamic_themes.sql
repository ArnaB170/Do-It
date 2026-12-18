-- Allow any valid lowercase theme slug so new web-deployed themes work without DB migrations
alter table public.tasks drop constraint if exists tasks_theme_id_check;
alter table public.tasks add constraint tasks_theme_id_check
  check (theme_id ~ '^[a-z0-9][a-z0-9-]{0,63}$');

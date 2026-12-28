-- Production notification system, preferences, realtime, dedupe logs, and auth triggers.
-- Safe to run multiple times (idempotent).

-- 1. Notifications table
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  workspace_id uuid references public.workspaces(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  title text not null check (char_length(title) between 1 and 300),
  message text not null default '',
  type text not null default 'update' check (
    type in (
      'assignment',
      'reassignment',
      'due',
      'mention',
      'milestone',
      'comment',
      'completed',
      'invite',
      'update'
    )
  ),
  task_id uuid references public.tasks(id) on delete cascade,
  project_id uuid references public.projects(id) on delete cascade,
  is_read boolean not null default false,
  dedupe_key text,
  created_at timestamptz not null default now()
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

create index if not exists notifications_user_unread_idx
  on public.notifications (user_id, is_read)
  where is_read = false;

create unique index if not exists notifications_user_dedupe_idx
  on public.notifications (user_id, dedupe_key)
  where dedupe_key is not null;

alter table public.notifications enable row level security;

drop policy if exists "users can read own notifications" on public.notifications;
create policy "users can read own notifications" on public.notifications
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "users can update own notifications" on public.notifications;
create policy "users can update own notifications" on public.notifications
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "workspace members can create notifications" on public.notifications;
create policy "workspace members can create notifications" on public.notifications
  for insert to authenticated
  with check (
    workspace_id is not null
    and public.is_workspace_member(workspace_id)
    and exists (
      select 1 from public.workspace_members wm
      where wm.workspace_id = notifications.workspace_id
        and wm.user_id = notifications.user_id
    )
  );

-- Enable Supabase Realtime for instant notification delivery.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'notifications'
  ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end;
$$;

-- 2. Notification preferences table
create table if not exists public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  task_assignment_emails boolean not null default true,
  project_invitation_emails boolean not null default true,
  deadline_reminder_emails boolean not null default true,
  task_update_emails boolean not null default false,
  in_app_notifications boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.notification_preferences enable row level security;

drop policy if exists "users can read own notification preferences" on public.notification_preferences;
create policy "users can read own notification preferences" on public.notification_preferences
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "users can upsert own notification preferences" on public.notification_preferences;
create policy "users can upsert own notification preferences" on public.notification_preferences
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists "users can update own notification preferences" on public.notification_preferences;
create policy "users can update own notification preferences" on public.notification_preferences
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Backfill preferences for existing profiles.
insert into public.notification_preferences (user_id)
select id from public.profiles
on conflict (user_id) do nothing;

-- 3. Deadline reminder deduplication log
create table if not exists public.task_reminder_logs (
  task_id uuid not null references public.tasks(id) on delete cascade,
  reminder_type text not null check (reminder_type in ('due_24h', 'due_today')),
  target_date date not null,
  sent_at timestamptz not null default now(),
  primary key (task_id, reminder_type, target_date)
);

alter table public.task_reminder_logs enable row level security;

-- Only service role (Edge Functions / cron) should manage reminder logs.
drop policy if exists "members can read reminder logs" on public.task_reminder_logs;
create policy "members can read reminder logs" on public.task_reminder_logs
  for select to authenticated
  using (
    exists (
      select 1 from public.tasks t
      where t.id = task_reminder_logs.task_id
        and public.is_workspace_member(t.workspace_id)
    )
  );

-- 4. Safe idempotent handle_new_user() supporting Email/Password, OTP, and Google OAuth
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  new_workspace_id uuid;
  display_name text;
  user_initials text;
begin
  display_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(new.email, '@', 1)
  );
  user_initials := upper(left(display_name, 2));

  insert into public.profiles (id, name, initials, email)
  values (new.id, display_name, user_initials, new.email)
  on conflict (id) do update
  set email = coalesce(excluded.email, public.profiles.email),
      name = coalesce(nullif(public.profiles.name, 'New user'), excluded.name);

  insert into public.notification_preferences (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  if not exists (
    select 1 from public.workspace_members where user_id = new.id
  ) then
    insert into public.workspaces (name, slug, created_by)
    values (
      display_name || '''s workspace',
      'workspace-' || replace(new.id::text, '-', ''),
      new.id
    )
    on conflict (slug) do nothing
    returning id into new_workspace_id;

    if new_workspace_id is null then
      select id into new_workspace_id
      from public.workspaces
      where slug = 'workspace-' || replace(new.id::text, '-', '')
      limit 1;
    end if;

    if new_workspace_id is not null then
      insert into public.workspace_members (workspace_id, user_id, role)
      values (new_workspace_id, new.id, 'Owner')
      on conflict (workspace_id, user_id) do nothing;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 5. Automatic in-app notification helper (respects user preferences & avoids duplicates)
create or replace function public.create_app_notification(
  p_user_id uuid,
  p_workspace_id uuid,
  p_actor_id uuid,
  p_title text,
  p_message text,
  p_type text,
  p_task_id uuid default null,
  p_project_id uuid default null,
  p_dedupe_key text default null
)
returns void language plpgsql security definer set search_path = public as $$
declare
  allows_in_app boolean;
begin
  if p_user_id is null then return; end if;
  if p_actor_id is not null and p_user_id = p_actor_id then return; end if;

  select coalesce(in_app_notifications, true)
    into allows_in_app
    from public.notification_preferences
   where user_id = p_user_id;

  if coalesce(allows_in_app, true) is false then return; end if;

  insert into public.notifications (
    user_id, workspace_id, actor_id, title, message, type, task_id, project_id, dedupe_key
  )
  values (
    p_user_id, p_workspace_id, p_actor_id, p_title, p_message, p_type, p_task_id, p_project_id, p_dedupe_key
  )
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
end;
$$;

-- 6. Automatic triggers on public.tasks
create or replace function public.notify_task_events()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  actor uuid := coalesce(auth.uid(), new.created_by);
  project_name text;
begin
  select name into project_name from public.projects where id = new.project_id;

  if tg_op = 'INSERT' then
    if new.assignee_id is not null and new.assignee_id <> actor then
      perform public.create_app_notification(
        new.assignee_id,
        new.workspace_id,
        actor,
        'Assigned to you: ' || new.title,
        coalesce('Project: ' || project_name, 'A new task has been assigned to you.'),
        'assignment',
        new.id,
        new.project_id,
        'task-assigned:' || new.id::text || ':' || new.assignee_id::text
      );
    end if;
    return new;
  end if;

  if tg_op = 'UPDATE' then
    -- Reassignment
    if new.assignee_id is distinct from old.assignee_id and new.assignee_id is not null then
      perform public.create_app_notification(
        new.assignee_id,
        new.workspace_id,
        actor,
        'Task reassigned to you: ' || new.title,
        coalesce('Project: ' || project_name, 'You are now the assignee for this task.'),
        'reassignment',
        new.id,
        new.project_id,
        'task-reassigned:' || new.id::text || ':' || new.assignee_id::text || ':' || date_trunc('minute', now())::text
      );
    end if;

    -- Task completed
    if new.status = 'completed' and old.status is distinct from 'completed' then
      if new.assignee_id is not null and new.assignee_id <> actor then
        perform public.create_app_notification(
          new.assignee_id,
          new.workspace_id,
          actor,
          'Task completed: ' || new.title,
          coalesce('Project: ' || project_name, 'This task was marked completed.'),
          'completed',
          new.id,
          new.project_id,
          'task-completed:' || new.id::text || ':' || date_trunc('hour', now())::text
        );
      end if;
      if new.created_by is not null and new.created_by <> actor and new.created_by is distinct from new.assignee_id then
        perform public.create_app_notification(
          new.created_by,
          new.workspace_id,
          actor,
          'Task completed: ' || new.title,
          coalesce('Project: ' || project_name, 'This task was marked completed.'),
          'completed',
          new.id,
          new.project_id,
          'task-completed-creator:' || new.id::text || ':' || date_trunc('hour', now())::text
        );
      end if;
    -- Important update (priority / due_date / status)
    elsif (
      new.status is distinct from old.status
      or new.priority is distinct from old.priority
      or new.due_date is distinct from old.due_date
    ) and new.assignee_id is not null and new.assignee_id <> actor then
      perform public.create_app_notification(
        new.assignee_id,
        new.workspace_id,
        actor,
        'Task updated: ' || new.title,
        'Status: ' || replace(new.status::text, '_', ' ') || ' · Priority: ' || new.priority::text,
        'update',
        new.id,
        new.project_id,
        'task-updated:' || new.id::text || ':' || new.status::text || ':' || new.priority::text || ':' || coalesce(new.due_date::text, '') || ':' || date_trunc('minute', now())::text
      );
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists tasks_notify_events on public.tasks;
create trigger tasks_notify_events
  after insert or update on public.tasks
  for each row execute procedure public.notify_task_events();

-- 7. Automatic trigger on public.task_comments
create or replace function public.notify_comment_event()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  t record;
begin
  select id, workspace_id, project_id, title, assignee_id, created_by
    into t
    from public.tasks
   where id = new.task_id;

  if not found then return new; end if;

  if t.assignee_id is not null and t.assignee_id <> new.author_id then
    perform public.create_app_notification(
      t.assignee_id, t.workspace_id, new.author_id,
      'New comment on ' || t.title, left(new.body, 140), 'comment', t.id, t.project_id,
      'comment:' || new.id::text || ':' || t.assignee_id::text
    );
  end if;

  if t.created_by is not null and t.created_by <> new.author_id and t.created_by is distinct from t.assignee_id then
    perform public.create_app_notification(
      t.created_by, t.workspace_id, new.author_id,
      'New comment on ' || t.title, left(new.body, 140), 'comment', t.id, t.project_id,
      'comment:' || new.id::text || ':' || t.created_by::text
    );
  end if;

  return new;
end;
$$;

drop trigger if exists task_comments_notify on public.task_comments;
create trigger task_comments_notify
  after insert on public.task_comments
  for each row execute procedure public.notify_comment_event();

-- 8. Optional Supabase Cron setup for deadline reminders (run manually in SQL Editor):
-- First enable extensions `pg_cron` and `pg_net` in Database -> Extensions.
-- Then replace <PROJECT_REF> and <CRON_SECRET> and run:
--
-- select cron.schedule(
--   'taskflow-deadline-reminders',
--   '0 * * * *',
--   $$
--   select net.http_post(
--     url := 'https://<PROJECT_REF>.supabase.co/functions/v1/send-deadline-reminders',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'x-cron-secret', '<CRON_SECRET>'
--     ),
--     body := '{}'::jsonb
--   );
--   $$
-- );

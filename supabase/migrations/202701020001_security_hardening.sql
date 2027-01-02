-- Security hardening and missing schema. Safe to run multiple times (idempotent).
-- Apply after the four earlier migrations (Supabase SQL Editor or `supabase db push`).

-- 1. Reality tables (previously created only by a one-off script)
create table if not exists public.commitments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  project_id uuid references public.projects on delete cascade,
  title text not null,
  owner_id uuid references public.profiles on delete set null,
  due_date date,
  status text not null default 'open',
  confidence integer not null default 50 check (confidence between 0 and 100),
  evidence text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.assumptions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  project_id uuid references public.projects on delete cascade,
  statement text not null,
  owner_id uuid references public.profiles on delete set null,
  review_date date,
  status text not null default 'active',
  impact text not null default 'medium',
  created_at timestamptz not null default now()
);
create table if not exists public.decisions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  project_id uuid references public.projects on delete cascade,
  title text not null,
  rationale text not null default '',
  owner_id uuid references public.profiles on delete set null,
  review_date date,
  decided_at timestamptz not null default now()
);

-- 2. Role helpers
create or replace function public.can_edit_workspace(w uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from workspace_members
    where workspace_id = w and user_id = auth.uid() and role <> 'Viewer');
$$;

create or replace function public.is_workspace_owner(w uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from workspace_members
    where workspace_id = w and user_id = auth.uid() and role = 'Owner');
$$;

create or replace function public.shares_workspace(u uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from workspace_members a
    join workspace_members b using (workspace_id)
    where a.user_id = auth.uid() and b.user_id = u);
$$;

-- Lets the email sender respect a teammate's opt-out without exposing their preferences row.
create or replace function public.wants_email(p_user uuid, p_kind text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.shares_workspace(p_user) and coalesce((
    select case p_kind
      when 'task_assigned' then task_assignment_emails
      when 'task_reassigned' then task_assignment_emails
      when 'task_updated' then task_update_emails
      when 'task_completed' then task_update_emails
      when 'project_invite' then project_invitation_emails
      else true
    end
    from notification_preferences where user_id = p_user), true);
$$;
revoke execute on function public.wants_email(uuid, text) from public, anon;
grant execute on function public.wants_email(uuid, text) to authenticated;

-- 3. Profiles: visible to yourself and teammates only; email follows auth and is not user-editable
drop policy if exists "members can read profiles" on public.profiles;
create policy "members can read profiles" on public.profiles for select to authenticated
  using (id = auth.uid() or public.shares_workspace(id));

revoke update on public.profiles from anon, authenticated;
grant update (name, initials, title, avatar_color, timezone) on public.profiles to authenticated;

update public.profiles p set email = u.email
from auth.users u where u.id = p.id and p.email is distinct from u.email;

create or replace function public.sync_profile_email() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update profiles set email = new.email where id = new.id;
  return new;
end;
$$;
drop trigger if exists on_auth_user_email_changed on auth.users;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row execute procedure public.sync_profile_email();

-- 4. Notifications can only be created by database triggers; long task titles no longer fail
create or replace function public.create_app_notification(
  p_user_id uuid, p_workspace_id uuid, p_actor_id uuid, p_title text, p_message text, p_type text,
  p_task_id uuid default null, p_project_id uuid default null, p_dedupe_key text default null)
returns void language plpgsql security definer set search_path = public as $$
declare allows_in_app boolean;
begin
  if p_user_id is null or p_user_id = p_actor_id then return; end if;
  select in_app_notifications into allows_in_app
    from notification_preferences where user_id = p_user_id;
  if coalesce(allows_in_app, true) is false then return; end if;
  insert into notifications
    (user_id, workspace_id, actor_id, title, message, type, task_id, project_id, dedupe_key)
  values
    (p_user_id, p_workspace_id, p_actor_id, left(p_title, 300), coalesce(p_message, ''), p_type,
     p_task_id, p_project_id, p_dedupe_key)
  on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
end;
$$;
revoke execute on function public.create_app_notification(uuid,uuid,uuid,text,text,text,uuid,uuid,text)
  from public, anon, authenticated;
grant execute on function public.create_app_notification(uuid,uuid,uuid,text,text,text,uuid,uuid,text)
  to service_role;
drop policy if exists "workspace members can create notifications" on public.notifications;

-- 5. Memberships: joining happens only through invitations; the Owner cannot be changed or removed
drop policy if exists "admins manage memberships" on public.workspace_members;
revoke insert, update on public.workspace_members from anon, authenticated;
grant update (role) on public.workspace_members to authenticated;
drop policy if exists "admins change roles" on public.workspace_members;
create policy "admins change roles" on public.workspace_members for update to authenticated
  using (public.is_workspace_admin(workspace_id) and role <> 'Owner')
  with check (public.is_workspace_admin(workspace_id) and role <> 'Owner');
drop policy if exists "admins remove or self leave" on public.workspace_members;
create policy "admins remove or self leave" on public.workspace_members for delete to authenticated
  using (role <> 'Owner' and (user_id = auth.uid() or public.is_workspace_admin(workspace_id)));

-- 6. Invitations: tokens visible to admins and the invitee only; nobody can invite an Owner
drop policy if exists "members read workspace invitations" on public.workspace_invitations;
drop policy if exists "admins or invitee read invitations" on public.workspace_invitations;
create policy "admins or invitee read invitations" on public.workspace_invitations
  for select to authenticated
  using (public.is_workspace_admin(workspace_id)
         or lower(email) = lower(nullif(auth.jwt() ->> 'email', '')));

drop policy if exists "admins manage workspace invitations" on public.workspace_invitations;
drop policy if exists "admins create invitations" on public.workspace_invitations;
create policy "admins create invitations" on public.workspace_invitations
  for insert to authenticated
  with check (public.is_workspace_admin(workspace_id) and invited_by = auth.uid() and role <> 'Owner');
drop policy if exists "admins update invitations" on public.workspace_invitations;
create policy "admins update invitations" on public.workspace_invitations
  for update to authenticated
  using (public.is_workspace_admin(workspace_id))
  with check (public.is_workspace_admin(workspace_id) and role <> 'Owner');
drop policy if exists "admins delete invitations" on public.workspace_invitations;
create policy "admins delete invitations" on public.workspace_invitations
  for delete to authenticated
  using (public.is_workspace_admin(workspace_id));

-- Owner invitations made under the old rules would create a second, unremovable owner.
update public.workspace_invitations set status = 'revoked' where status = 'pending' and role = 'Owner';

create or replace function public.accept_workspace_invitation(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  inv record;
  caller_id uuid := auth.uid();
  caller_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if caller_id is null then
    raise exception 'Please sign in before accepting this invitation.';
  end if;
  select * into inv from workspace_invitations where token = p_token for update;
  if not found then raise exception 'Invitation not found or invalid.'; end if;
  if caller_email = '' or lower(inv.email) <> caller_email then
    raise exception 'Please sign in with the email address this invitation was sent to.';
  end if;
  if inv.status <> 'pending' then
    raise exception 'This invitation has already been %.', inv.status;
  end if;
  if inv.expires_at < now() then raise exception 'This invitation has expired.'; end if;
  if inv.role = 'Owner' then raise exception 'This invitation is no longer valid.'; end if;
  insert into workspace_members (workspace_id, user_id, role)
    values (inv.workspace_id, caller_id, inv.role)
    on conflict (workspace_id, user_id) do nothing;
  update workspace_invitations set status = 'accepted' where id = inv.id;
  return jsonb_build_object('workspace_id', inv.workspace_id, 'role', inv.role);
end;
$$;
revoke execute on function public.accept_workspace_invitation(text) from public, anon;
grant execute on function public.accept_workspace_invitation(text) to authenticated;

-- 7. Viewers are read-only
do $$
declare t text; r record;
begin
  foreach t in array array['projects','tasks','task_files','commitments','assumptions','decisions'] loop
    execute format('alter table public.%I enable row level security', t);
    for r in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', r.policyname, t);
    end loop;
    execute format('create policy "members read" on public.%I for select to authenticated using (public.is_workspace_member(workspace_id))', t);
    execute format('create policy "editors insert" on public.%I for insert to authenticated with check (public.can_edit_workspace(workspace_id))', t);
    execute format('create policy "editors update" on public.%I for update to authenticated using (public.can_edit_workspace(workspace_id)) with check (public.can_edit_workspace(workspace_id))', t);
    execute format('create policy "editors delete" on public.%I for delete to authenticated using (public.can_edit_workspace(workspace_id))', t);
  end loop;
end;
$$;

drop policy "editors insert" on public.tasks;
create policy "editors insert" on public.tasks for insert to authenticated
  with check (public.can_edit_workspace(workspace_id) and created_by = auth.uid());
drop policy "editors insert" on public.task_files;
create policy "editors insert" on public.task_files for insert to authenticated
  with check (public.can_edit_workspace(workspace_id) and uploaded_by = auth.uid());

drop policy if exists "members access subtasks" on public.task_subtasks;
drop policy if exists "members read" on public.task_subtasks;
create policy "members read" on public.task_subtasks for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id and public.is_workspace_member(t.workspace_id)));
drop policy if exists "editors write" on public.task_subtasks;
create policy "editors write" on public.task_subtasks for all to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id and public.can_edit_workspace(t.workspace_id)))
  with check (exists (select 1 from public.tasks t where t.id = task_id and public.can_edit_workspace(t.workspace_id)));

drop policy if exists "members access project milestones" on public.project_milestones;
drop policy if exists "members read" on public.project_milestones;
create policy "members read" on public.project_milestones for select to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and public.is_workspace_member(p.workspace_id)));
drop policy if exists "editors write" on public.project_milestones;
create policy "editors write" on public.project_milestones for all to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and public.can_edit_workspace(p.workspace_id)))
  with check (exists (select 1 from public.projects p where p.id = project_id and public.can_edit_workspace(p.workspace_id)));

drop policy if exists "members access saved views" on public.saved_views;
drop policy if exists "members read" on public.saved_views;
create policy "members read" on public.saved_views for select to authenticated
  using (public.is_workspace_member(workspace_id));
drop policy if exists "own write" on public.saved_views;
create policy "own write" on public.saved_views for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.is_workspace_member(workspace_id));

-- 8. Comments cannot cross workspaces; only the author or an admin can delete one
drop policy if exists "members access task comments" on public.task_comments;
drop policy if exists "members read" on public.task_comments;
create policy "members read" on public.task_comments for select to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id and public.is_workspace_member(t.workspace_id)));
drop policy if exists "editors insert" on public.task_comments;
create policy "editors insert" on public.task_comments for insert to authenticated
  with check (author_id = auth.uid()
    and exists (select 1 from public.tasks t where t.id = task_id and public.can_edit_workspace(t.workspace_id)));
drop policy if exists "author update" on public.task_comments;
create policy "author update" on public.task_comments for update to authenticated
  using (author_id = auth.uid())
  with check (author_id = auth.uid()
    and exists (select 1 from public.tasks t where t.id = task_id and public.can_edit_workspace(t.workspace_id)));
drop policy if exists "author or admin delete" on public.task_comments;
create policy "author or admin delete" on public.task_comments for delete to authenticated
  using (exists (select 1 from public.tasks t where t.id = task_id
    and ((author_id = auth.uid() and public.is_workspace_member(t.workspace_id))
         or public.is_workspace_admin(t.workspace_id))));

-- 9. A row's project and assignee must belong to the same workspace
create or replace function public.check_project_workspace() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.project_id is not null and not exists (
    select 1 from projects where id = new.project_id and workspace_id = new.workspace_id) then
    raise exception 'Project does not belong to this workspace.';
  end if;
  return new;
end;
$$;

create or replace function public.check_task_assignee() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.assignee_id is not null
     and (tg_op = 'INSERT' or new.assignee_id is distinct from old.assignee_id
          or new.workspace_id <> old.workspace_id)
     and not exists (select 1 from workspace_members
                     where workspace_id = new.workspace_id and user_id = new.assignee_id) then
    raise exception 'Assignee is not a member of this workspace.';
  end if;
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['tasks','task_files','commitments','assumptions','decisions'] loop
    execute format('drop trigger if exists check_project_workspace on public.%I', t);
    execute format('create trigger check_project_workspace before insert or update of project_id, workspace_id on public.%I for each row execute procedure public.check_project_workspace()', t);
  end loop;
end;
$$;
drop trigger if exists check_task_assignee on public.tasks;
create trigger check_task_assignee before insert or update of assignee_id, workspace_id on public.tasks
  for each row execute procedure public.check_task_assignee();

-- 10. Activity entries cannot be forged in someone else's name
drop policy if exists "members insert activities" on public.activities;
create policy "members insert activities" on public.activities for insert to authenticated
  with check (public.is_workspace_member(workspace_id) and actor_id = auth.uid());

-- 11. Every email kind the app sends can be logged
alter table public.email_events drop constraint if exists email_events_kind_check;
alter table public.email_events add constraint email_events_kind_check check (kind in
  ('welcome','task_assigned','task_reassigned','task_updated','task_completed','project_invite',
   'deadline_reminder','comment','password_reset','test'));

-- 12. Signup no longer fails for very long or missing names
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare ws uuid; display_name text;
begin
  display_name := left(coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(new.email, '@', 1), ''),
    'New user'), 100);
  insert into profiles (id, name, initials, email)
    values (new.id, display_name, upper(left(display_name, 2)), new.email)
    on conflict (id) do update set email = coalesce(excluded.email, profiles.email);
  insert into notification_preferences (user_id) values (new.id) on conflict (user_id) do nothing;
  if not exists (select 1 from workspace_members m where m.user_id = new.id) then
    insert into workspaces (name, slug, created_by)
      values (display_name || '''s workspace', 'workspace-' || replace(new.id::text, '-', ''), new.id)
      on conflict (slug) do update set slug = excluded.slug
      returning id into ws;
    insert into workspace_members (workspace_id, user_id, role)
      values (ws, new.id, 'Owner') on conflict do nothing;
  end if;
  return new;
end;
$$;

-- 13. Private file storage, scoped by the workspace id that prefixes each object path
insert into storage.buckets (id, name, public, file_size_limit)
  values ('task-files', 'task-files', false, 26214400)
  on conflict (id) do update set public = false;

drop policy if exists "task files read" on storage.objects;
create policy "task files read" on storage.objects for select to authenticated
  using (bucket_id = 'task-files' and exists (
    select 1 from public.workspace_members m
    where m.user_id = auth.uid() and m.workspace_id::text = (storage.foldername(name))[1]));
drop policy if exists "task files insert" on storage.objects;
create policy "task files insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'task-files' and exists (
    select 1 from public.workspace_members m
    where m.user_id = auth.uid() and m.role <> 'Viewer'
      and m.workspace_id::text = (storage.foldername(name))[1]));
drop policy if exists "task files delete" on storage.objects;
create policy "task files delete" on storage.objects for delete to authenticated
  using (bucket_id = 'task-files' and exists (
    select 1 from public.workspace_members m
    where m.user_id = auth.uid() and m.role <> 'Viewer'
      and m.workspace_id::text = (storage.foldername(name))[1]));

-- 14. A first assignment is announced as an assignment, not a reassignment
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
        case when old.assignee_id is null then 'Assigned to you: ' else 'Task reassigned to you: ' end || new.title,
        coalesce('Project: ' || project_name, 'You are now the assignee for this task.'),
        case when old.assignee_id is null then 'assignment' else 'reassignment' end,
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

-- 15. Removing or leaving a workspace frees that person's open tasks
create or replace function public.unassign_removed_member() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update tasks set assignee_id = null
  where workspace_id = old.workspace_id and assignee_id = old.user_id and status <> 'completed';
  return old;
end;
$$;
drop trigger if exists unassign_removed_member on public.workspace_members;
create trigger unassign_removed_member after delete on public.workspace_members
  for each row execute procedure public.unassign_removed_member();

-- Full persistence migration: workspace invitations, project milestones, saved views, activities.
-- Safe to run multiple times (idempotent).

-- 1. Workspace invitations
create table if not exists public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null,
  role public.member_role not null default 'Member',
  token text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  invited_by uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  expires_at timestamptz not null default (now() + interval '7 days'),
  created_at timestamptz not null default now()
);

create index if not exists workspace_invitations_workspace_idx
  on public.workspace_invitations (workspace_id, created_at desc);

create index if not exists workspace_invitations_email_idx
  on public.workspace_invitations (lower(email));

alter table public.workspace_invitations enable row level security;

drop policy if exists "members read workspace invitations" on public.workspace_invitations;
create policy "members read workspace invitations" on public.workspace_invitations
  for select to authenticated
  using (public.is_workspace_member(workspace_id) or lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));

drop policy if exists "admins manage workspace invitations" on public.workspace_invitations;
create policy "admins manage workspace invitations" on public.workspace_invitations
  for all to authenticated
  using (public.is_workspace_admin(workspace_id))
  with check (public.is_workspace_admin(workspace_id));

-- Secure RPC to accept an invitation token for the signed-in user.
create or replace function public.accept_workspace_invitation(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  inv record;
  caller_id uuid := auth.uid();
  caller_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if caller_id is null then
    raise exception 'Please sign in before accepting this invitation.';
  end if;

  select * into inv
  from public.workspace_invitations
  where token = p_token
  limit 1;

  if not found then
    raise exception 'Invitation not found or invalid.';
  end if;

  if inv.status <> 'pending' then
    raise exception 'This invitation has already been %.', inv.status;
  end if;

  if inv.expires_at < now() then
    update public.workspace_invitations set status = 'expired' where id = inv.id;
    raise exception 'This invitation has expired.';
  end if;

  if caller_email <> '' and lower(inv.email) <> caller_email then
    raise exception 'Please sign in with % to accept this invitation.', inv.email;
  end if;

  insert into public.workspace_members (workspace_id, user_id, role)
  values (inv.workspace_id, caller_id, inv.role)
  on conflict (workspace_id, user_id) do nothing;

  update public.workspace_invitations set status = 'accepted' where id = inv.id;

  return jsonb_build_object(
    'workspace_id', inv.workspace_id,
    'role', inv.role
  );
end;
$$;

-- 2. Project milestones
create table if not exists public.project_milestones (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 300),
  due_date date,
  done boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists project_milestones_project_idx
  on public.project_milestones (project_id, position, created_at);

alter table public.project_milestones enable row level security;

drop policy if exists "members access project milestones" on public.project_milestones;
create policy "members access project milestones" on public.project_milestones
  for all to authenticated
  using (exists (select 1 from public.projects p where p.id = project_id and public.is_workspace_member(p.workspace_id)))
  with check (exists (select 1 from public.projects p where p.id = project_id and public.is_workspace_member(p.workspace_id)));

-- 3. Saved views
create table if not exists public.saved_views (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  filters jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists saved_views_workspace_idx on public.saved_views (workspace_id, created_at desc);

alter table public.saved_views enable row level security;

drop policy if exists "members access saved views" on public.saved_views;
create policy "members access saved views" on public.saved_views
  for all to authenticated
  using (public.is_workspace_member(workspace_id))
  with check (public.is_workspace_member(workspace_id) and user_id = auth.uid());

-- 4. Workspace activities
create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target text not null,
  project_id uuid references public.projects(id) on delete set null,
  task_id uuid references public.tasks(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists activities_workspace_created_idx on public.activities (workspace_id, created_at desc);

alter table public.activities enable row level security;

drop policy if exists "members read activities" on public.activities;
create policy "members read activities" on public.activities
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists "members insert activities" on public.activities;
create policy "members insert activities" on public.activities
  for insert to authenticated
  with check (public.is_workspace_member(workspace_id));

-- 5. Allow users to update their own notification read state cleanly (and add delete own).
drop policy if exists "users can delete own notifications" on public.notifications;
create policy "users can delete own notifications" on public.notifications
  for delete to authenticated
  using (user_id = auth.uid());

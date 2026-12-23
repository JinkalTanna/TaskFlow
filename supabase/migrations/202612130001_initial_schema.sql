-- TaskFlow SaaS baseline. Apply with `supabase db push` after linking a project.
create extension if not exists "pgcrypto";

create type public.member_role as enum ('Owner', 'Admin', 'Member', 'Viewer');
create type public.task_status as enum ('backlog', 'todo', 'in_progress', 'in_review', 'completed');
create type public.task_priority as enum ('low', 'medium', 'high', 'urgent');
create type public.project_status as enum ('planning', 'active', 'on_hold', 'completed', 'archived');

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default 'New user',
  initials text not null default 'NU',
  title text not null default 'Team member',
  avatar_color text not null default '#F59E0B',
  timezone text not null default 'UTC',
  created_at timestamptz not null default now()
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  plan text not null default 'free',
  created_by uuid not null references public.profiles(id),
  created_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  role public.member_role not null default 'Member',
  joined_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  key text not null,
  name text not null,
  description text not null default '',
  status public.project_status not null default 'planning',
  health text not null default 'on_track' check (health in ('on_track', 'at_risk', 'off_track')),
  owner_id uuid references public.profiles on delete set null,
  start_date date,
  due_date date,
  created_at timestamptz not null default now(),
  unique (workspace_id, key)
);

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  project_id uuid not null references public.projects on delete cascade,
  task_number bigint generated always as identity,
  title text not null check (char_length(title) between 1 and 500),
  description text not null default '',
  status public.task_status not null default 'todo',
  priority public.task_priority not null default 'medium',
  assignee_id uuid references public.profiles on delete set null,
  created_by uuid not null references public.profiles,
  start_date date,
  due_date date,
  estimate_hours numeric(8,2) not null default 0 check (estimate_hours >= 0),
  labels text[] not null default '{}',
  recurrence text not null default 'none',
  parent_task_id uuid references public.tasks on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (project_id, task_number)
);

create table public.task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks on delete cascade,
  author_id uuid not null references public.profiles,
  body text not null check (char_length(body) between 1 and 10000),
  created_at timestamptz not null default now()
);

create table public.task_subtasks (
  id uuid primary key default gen_random_uuid(),
  task_id uuid not null references public.tasks on delete cascade,
  title text not null check (char_length(title) between 1 and 500),
  done boolean not null default false,
  position integer not null default 0
);

create table public.task_files (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  task_id uuid references public.tasks on delete cascade,
  project_id uuid not null references public.projects on delete cascade,
  uploaded_by uuid not null references public.profiles,
  name text not null,
  storage_path text not null unique,
  content_type text not null,
  byte_size bigint not null check (byte_size >= 0),
  created_at timestamptz not null default now()
);

create index tasks_workspace_project_idx on public.tasks(workspace_id, project_id, status);
create index tasks_assignee_due_date_idx on public.tasks(assignee_id, due_date);
create index task_comments_task_id_idx on public.task_comments(task_id, created_at);

create or replace function public.is_workspace_member(target_workspace uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = target_workspace and user_id = auth.uid()
  );
$$;

create or replace function public.is_workspace_admin(target_workspace uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.workspace_members
    where workspace_id = target_workspace and user_id = auth.uid() and role in ('Owner', 'Admin')
  );
$$;

alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.projects enable row level security;
alter table public.tasks enable row level security;
alter table public.task_comments enable row level security;
alter table public.task_subtasks enable row level security;
alter table public.task_files enable row level security;

create policy "members can read profiles" on public.profiles for select to authenticated using (true);
create policy "users can update their profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "members can read workspaces" on public.workspaces for select to authenticated using (public.is_workspace_member(id));
create policy "members can create workspaces" on public.workspaces for insert to authenticated with check (created_by = auth.uid());
create policy "members can read memberships" on public.workspace_members for select to authenticated using (public.is_workspace_member(workspace_id));
create policy "admins manage memberships" on public.workspace_members for all to authenticated using (public.is_workspace_admin(workspace_id)) with check (public.is_workspace_admin(workspace_id));
create policy "members access projects" on public.projects for all to authenticated using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
create policy "members access tasks" on public.tasks for all to authenticated using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
create policy "members access task comments" on public.task_comments for all to authenticated using (exists (select 1 from public.tasks t where t.id = task_id and public.is_workspace_member(t.workspace_id))) with check (author_id = auth.uid());
create policy "members access subtasks" on public.task_subtasks for all to authenticated using (exists (select 1 from public.tasks t where t.id = task_id and public.is_workspace_member(t.workspace_id))) with check (exists (select 1 from public.tasks t where t.id = task_id and public.is_workspace_member(t.workspace_id)));
create policy "members access files" on public.task_files for all to authenticated using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name, initials)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    upper(left(coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)), 2))
  );
  insert into public.workspaces (name, slug, created_by)
  values (
    coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)) || '''s workspace',
    'workspace-' || replace(new.id::text, '-', ''),
    new.id
  );
  insert into public.workspace_members (workspace_id, user_id, role)
  select id, new.id, 'Owner' from public.workspaces where created_by = new.id;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

create or replace function public.touch_task_updated_at()
returns trigger language plpgsql as $$ begin new.updated_at = now(); return new; end; $$;
create trigger tasks_set_updated_at before update on public.tasks for each row execute procedure public.touch_task_updated_at();

-- Create this bucket in the Supabase dashboard or CLI: task-files (private).
-- Add matching storage.objects policies scoped to workspace-id prefixes before enabling uploads.

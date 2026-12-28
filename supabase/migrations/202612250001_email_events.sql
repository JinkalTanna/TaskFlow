-- Custom transactional email pipeline: delivery audit log + profile email column.
-- Safe to run multiple times (idempotent).

alter table public.profiles add column if not exists email text;

-- Backfill existing profile emails from auth.users when present.
update public.profiles p
set email = u.email
from auth.users u
where p.id = u.id and (p.email is null or p.email = '');

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare workspace_id uuid;
begin
  insert into public.profiles (id, name, initials, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)),
    upper(left(coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)), 2)),
    new.email
  );
  insert into public.workspaces (name, slug, created_by)
  values (
    coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)) || '''s workspace',
    'workspace-' || replace(new.id::text, '-', ''),
    new.id
  )
  returning id into workspace_id;
  insert into public.workspace_members (workspace_id, user_id, role)
  values (workspace_id, new.id, 'Owner');
  return new;
end;
$$;

create table if not exists public.email_events (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces on delete cascade,
  recipient text not null,
  kind text not null check (kind in ('welcome', 'task_assigned', 'task_updated', 'password_reset', 'test')),
  subject text not null,
  status text not null check (status in ('sent', 'skipped', 'failed')),
  provider text not null default 'resend',
  provider_id text,
  error_message text,
  created_at timestamptz not null default now()
);

create index if not exists email_events_workspace_created_idx
  on public.email_events (workspace_id, created_at desc);

alter table public.email_events enable row level security;

drop policy if exists "members can read email events" on public.email_events;
create policy "members can read email events" on public.email_events
  for select to authenticated
  using (public.is_workspace_member(workspace_id));

drop policy if exists "members can insert email events" on public.email_events;
create policy "members can insert email events" on public.email_events
  for insert to authenticated
  with check (public.is_workspace_member(workspace_id));

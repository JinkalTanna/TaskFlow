-- Email sending limits, one sign-in email per sign-in, and a comment email preference.
-- Safe to run more than once.

-- 1. One row per app email. Sign-in codes share the same mailbox, so app mail is capped
--    well below Gmail's daily limit. `key` makes a given email send at most once.
create table if not exists public.email_sends (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete set null,
  key text unique,
  created_at timestamptz not null default now()
);
create index if not exists email_sends_created_idx on public.email_sends (created_at);
alter table public.email_sends enable row level security;
revoke all on public.email_sends from anon, authenticated;
grant select, insert on public.email_sends to service_role;

-- Call before sending. Keys are namespaced by caller, so nobody can block another user's email.
create or replace function public.claim_email(p_key text default null) returns boolean
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); added integer;
begin
  if me is null then return false; end if;
  perform pg_advisory_xact_lock(hashtext('taskflow.email_sends'));
  if (select count(*) from email_sends where created_at > now() - interval '24 hours') >= 300
     or (select count(*) from email_sends
         where user_id = me and created_at > now() - interval '24 hours') >= 50 then
    return false;
  end if;
  insert into email_sends (user_id, key) values (me, me::text || ':' || p_key)
    on conflict (key) do nothing;
  get diagnostics added = row_count;
  return added = 1;
end $$;
revoke execute on function public.claim_email(text) from public, anon;
grant execute on function public.claim_email(text) to authenticated;

-- 2. Comment emails can be switched off (on by default)
alter table public.notification_preferences
  add column if not exists comment_emails boolean not null default true;

create or replace function public.wants_email(p_user uuid, p_kind text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.shares_workspace(p_user) and coalesce((
    select case p_kind
      when 'task_assigned' then task_assignment_emails
      when 'task_reassigned' then task_assignment_emails
      when 'task_updated' then task_update_emails
      when 'task_completed' then task_update_emails
      when 'project_invite' then project_invitation_emails
      when 'comment' then comment_emails
      else true
    end
    from notification_preferences where user_id = p_user), true);
$$;

-- 3. The sign-in email kind can be logged
alter table public.email_events drop constraint if exists email_events_kind_check;
alter table public.email_events add constraint email_events_kind_check check (kind in
  ('welcome','login','task_assigned','task_reassigned','task_updated','task_completed',
   'project_invite','deadline_reminder','comment','password_reset','test'));

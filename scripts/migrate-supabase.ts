import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Client } from "pg";

function readEnv(path: string) {
  return Object.fromEntries(
    readFileSync(path, "utf8")
      .split(/\r?\n/)
      .filter((line) => line && !line.startsWith("#") && line.includes("="))
      .map((line) => {
        const index = line.indexOf("=");
        return [line.slice(0, index), line.slice(index + 1).replace(/^"|"$/g, "")];
      }),
  );
}

const env = readEnv(resolve(".env.vercel.local"));
const connectionString = env.POSTGRES_URL_NON_POOLING ?? env.POSTGRES_URL;
if (!connectionString)
  throw new Error("POSTGRES_URL is missing. Run `vercel env pull .env.vercel.local` first.");

const databaseUrl = new URL(connectionString);
databaseUrl.searchParams.delete("sslmode");
const client = new Client({
  connectionString: databaseUrl.toString(),
  ssl: { rejectUnauthorized: false },
});
await client.connect();
try {
  try {
    await client.query(
      readFileSync(resolve("supabase/migrations/202612130001_initial_schema.sql"), "utf8"),
    );
  } catch (error) {
    if (!(error instanceof Error) || !/already exists|duplicate/.test(error.message)) throw error;
  }
  await client.query(`
    create or replace function public.handle_new_user()
    returns trigger language plpgsql security definer set search_path = public as $$
    declare workspace_id uuid;
    begin
      insert into public.profiles (id, name, initials)
      values (new.id, coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)), upper(left(coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)), 2)));
      insert into public.workspaces (name, slug, created_by)
      values (coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)) || '''s workspace', 'workspace-' || replace(new.id::text, '-', ''), new.id)
      returning id into workspace_id;
      insert into public.workspace_members (workspace_id, user_id, role) values (workspace_id, new.id, 'Owner');
      return new;
    end;
    $$;
    create table if not exists public.commitments (
      id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces on delete cascade,
      project_id uuid references public.projects on delete cascade, title text not null, owner_id uuid references public.profiles on delete set null,
      due_date date, status text not null default 'open', confidence integer not null default 50 check(confidence between 0 and 100),
      evidence text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
    );
    create table if not exists public.assumptions (
      id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces on delete cascade,
      project_id uuid references public.projects on delete cascade, statement text not null, owner_id uuid references public.profiles on delete set null,
      review_date date, status text not null default 'active', impact text not null default 'medium', created_at timestamptz not null default now()
    );
    create table if not exists public.decisions (
      id uuid primary key default gen_random_uuid(), workspace_id uuid not null references public.workspaces on delete cascade,
      project_id uuid references public.projects on delete cascade, title text not null, rationale text not null default '',
      owner_id uuid references public.profiles on delete set null, review_date date, decided_at timestamptz not null default now()
    );
    alter table public.commitments enable row level security;
    alter table public.assumptions enable row level security;
    alter table public.decisions enable row level security;
    drop policy if exists "members access commitments" on public.commitments;
    drop policy if exists "members access assumptions" on public.assumptions;
    drop policy if exists "members access decisions" on public.decisions;
    create policy "members access commitments" on public.commitments for all to authenticated using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
    create policy "members access assumptions" on public.assumptions for all to authenticated using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
    create policy "members access decisions" on public.decisions for all to authenticated using (public.is_workspace_member(workspace_id)) with check (public.is_workspace_member(workspace_id));
  `);
  console.log("Supabase schema applied.");
} finally {
  await client.end();
}

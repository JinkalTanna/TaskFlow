// Runs the real migrations on an in-process Postgres and checks who can do what.
// `auth` and `storage` are minimal stand-ins, so hosted Supabase ownership is not covered.
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";

const dir = fileURLToPath(new URL("../supabase/migrations", import.meta.url));
const files = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort();
const HARDENING = "202701020001_security_hardening.sql";
const sql = (file: string) => readFileSync(`${dir}/${file}`, "utf8");

const ids = {
  owner: "0a000000-0000-4000-8000-000000000001",
  viewer: "0a000000-0000-4000-8000-000000000002",
  outsider: "0a000000-0000-4000-8000-000000000003",
  admin: "0a000000-0000-4000-8000-000000000004",
};
type Who = keyof typeof ids;

async function createDatabase() {
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(`
    create role anon; create role authenticated; create role service_role bypassrls;
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
    create function auth.jwt() returns jsonb language sql stable as
      $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint);
    create table storage.objects (id serial, bucket_id text, name text);
    alter table storage.objects enable row level security;
    create function storage.foldername(n text) returns text[] language sql immutable as
      $$ select (string_to_array(n, '/'))[1:array_length(string_to_array(n, '/'), 1) - 1] $$;
    create publication supabase_realtime;
    grant usage on schema public, auth, storage to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
    grant all on all tables in schema storage to authenticated;
    grant usage on all sequences in schema storage to authenticated;
  `);
  return db;
}

const addUser = (db: PGlite, who: Who, name: string = who) =>
  db.query("insert into auth.users values ($1,$2,$3)", [ids[who], `${who}@example.test`, { name }]);

const workspaceOf = async (db: PGlite, who: Who) =>
  (await db.query<{ id: string }>("select id from workspaces where created_by=$1", [ids[who]]))
    .rows[0]!.id;

/** Runs a statement with the row level security of a signed-in user. */
async function as(db: PGlite, who: Who, statement: string, params: unknown[] = []) {
  await db.query("select set_config('request.jwt.claims', $1, false)", [
    JSON.stringify({ sub: ids[who], email: `${who}@example.test` }),
  ]);
  await db.exec("set role authenticated");
  try {
    return await db.query<Record<string, unknown>>(statement, params);
  } finally {
    await db.exec("reset role");
  }
}

/** True when the statement errored or touched nothing. */
async function denied(db: PGlite, who: Who, statement: string, params: unknown[] = []) {
  try {
    const result = await as(db, who, statement, params);
    return result.rows.length === 0 && !result.affectedRows;
  } catch {
    return true;
  }
}

describe("access rules", () => {
  let db: PGlite;
  let W = "";
  let project = "";
  let foreignProject = "";
  let task = "";

  beforeAll(async () => {
    db = await createDatabase();
    for (const file of files) await db.exec(sql(file));
    // The hardening file and everything after it must be safe to run twice.
    for (const file of files.filter((f) => f >= HARDENING)) await db.exec(sql(file));

    for (const who of ["owner", "viewer", "admin"] as const) await addUser(db, who);
    await addUser(db, "outsider", "x".repeat(300)); // a very long name must not block signup
    W = await workspaceOf(db, "owner");
    const other = await workspaceOf(db, "outsider");

    for (const [who, role] of [
      ["viewer", "Viewer"],
      ["admin", "Admin"],
    ] as const) {
      await as(
        db,
        "owner",
        "insert into workspace_invitations (workspace_id,email,role,invited_by,token) values ($1,$2,$3,$4,$5)",
        [W, `${who}@example.test`, role, ids.owner, `tok-${who}`],
      );
      await as(db, who, "select accept_workspace_invitation($1)", [`tok-${who}`]);
    }

    const insertProject =
      "insert into projects (workspace_id,key,name) values ($1,$2,$2) returning id";
    project = (await as(db, "owner", insertProject, [W, "AAA"])).rows[0]!["id"] as string;
    foreignProject = (await as(db, "outsider", insertProject, [other, "BBB"])).rows[0]![
      "id"
    ] as string;
    task = (
      await as(
        db,
        "owner",
        "insert into tasks (workspace_id,project_id,title,created_by,assignee_id) values ($1,$2,$3,$4,$5) returning id",
        [W, project, "t".repeat(500), ids.owner, ids.admin],
      )
    ).rows[0]!["id"] as string;
  });

  it("lets members read and admins write", async () => {
    expect((await as(db, "viewer", "select id from tasks")).rows).toHaveLength(1);
    expect((await as(db, "admin", "select id from notifications")).rows).toHaveLength(1);
    expect((await as(db, "admin", "update tasks set status='completed'")).affectedRows).toBe(1);
  });

  it("keeps viewers read-only", async () => {
    expect(await denied(db, "viewer", "update tasks set title='x' returning id")).toBe(true);
    expect(await denied(db, "viewer", "delete from tasks returning id")).toBe(true);
    expect(
      await denied(
        db,
        "viewer",
        "insert into projects (workspace_id,key,name) values ($1,'V','V')",
        [W],
      ),
    ).toBe(true);
    expect(
      await denied(
        db,
        "viewer",
        "insert into task_comments (task_id,author_id,body) values ($1,$2,'hi')",
        [task, ids.viewer],
      ),
    ).toBe(true);
  });

  it("keeps workspaces apart", async () => {
    expect(
      await denied(
        db,
        "outsider",
        "insert into task_comments (task_id,author_id,body) values ($1,$2,'hi')",
        [task, ids.outsider],
      ),
    ).toBe(true);
    expect(
      await denied(
        db,
        "owner",
        "insert into tasks (workspace_id,project_id,title,created_by) values ($1,$2,'x',$3)",
        [W, foreignProject, ids.owner],
      ),
    ).toBe(true);
    expect(
      await denied(db, "owner", "update tasks set assignee_id=$1 returning id", [ids.outsider]),
    ).toBe(true);
    expect(await denied(db, "outsider", "select id from profiles where id=$1", [ids.owner])).toBe(
      true,
    );
  });

  it("protects the Owner and membership", async () => {
    expect(
      await denied(db, "admin", "insert into workspace_members values ($1,$2,'Member')", [
        W,
        ids.outsider,
      ]),
    ).toBe(true);
    expect(
      await denied(db, "admin", "update workspace_members set role='Owner' where user_id=$1", [
        ids.admin,
      ]),
    ).toBe(true);
    expect(
      await denied(db, "admin", "delete from workspace_members where user_id=$1", [ids.owner]),
    ).toBe(true);
    expect(
      await denied(
        db,
        "admin",
        "insert into workspace_invitations (workspace_id,email,role,invited_by) values ($1,'z@example.test','Owner',$2)",
        [W, ids.admin],
      ),
    ).toBe(true);
  });

  it("stops forged emails, notifications and activity", async () => {
    expect(
      await denied(db, "viewer", "update profiles set email='evil@example.test' returning id"),
    ).toBe(true);
    expect(
      await denied(db, "outsider", "select create_app_notification($1,$2,$3,'x','x','update')", [
        ids.owner,
        W,
        ids.outsider,
      ]),
    ).toBe(true);
    expect(
      await denied(
        db,
        "viewer",
        "insert into activities (workspace_id,actor_id,action,target) values ($1,$2,'a','b')",
        [W, ids.owner],
      ),
    ).toBe(true);
  });

  it("keeps files inside their workspace", async () => {
    const upload = "insert into storage.objects (bucket_id,name) values ('task-files',$1)";
    expect((await as(db, "owner", upload, [`${W}/a.txt`])).affectedRows).toBe(1);
    expect(await denied(db, "outsider", "select id from storage.objects")).toBe(true);
    expect(await denied(db, "outsider", upload, [`${W}/evil.txt`])).toBe(true);
  });

  it("limits app emails per user and sends a keyed email once", async () => {
    const claim = async (who: Who, key: string | null) =>
      (await as(db, who, "select claim_email($1) as ok", [key])).rows[0]!["ok"];

    expect(await claim("owner", "login:1")).toBe(true);
    expect(await claim("owner", "login:1")).toBe(false);
    // Keys belong to the caller, so one user cannot block another's email.
    expect(await claim("viewer", "login:1")).toBe(true);
    for (let i = 0; i < 49; i++) expect(await claim("owner", null)).toBe(true);
    expect(await claim("owner", null)).toBe(false);
    expect(await denied(db, "owner", "delete from email_sends")).toBe(true);
    expect(await denied(db, "owner", "select * from email_sends")).toBe(true);
  });

  it("frees open tasks when someone leaves", async () => {
    await as(db, "owner", "update tasks set status='todo', assignee_id=$1", [ids.admin]);
    await as(db, "admin", "delete from workspace_members where user_id=$1 and workspace_id=$2", [
      ids.admin,
      W,
    ]);
    const rows = (await as(db, "owner", "select assignee_id from tasks")).rows;
    expect(rows.every((r) => r["assignee_id"] === null)).toBe(true);
  });
});

describe("applying the hardening to an existing database", () => {
  it("revokes pending Owner invitations and refuses to accept one", async () => {
    const db = await createDatabase();
    for (const file of files.filter((f) => f < HARDENING)) await db.exec(sql(file));
    await addUser(db, "owner");
    await addUser(db, "viewer");
    const W = await workspaceOf(db, "owner");
    const invite =
      "insert into workspace_invitations (workspace_id,email,role,invited_by,token) values ($1,'viewer@example.test','Owner',$2,$3)";
    await db.query(invite, [W, ids.owner, "old-owner-invite"]);

    for (const file of files.filter((f) => f >= HARDENING)) await db.exec(sql(file));

    const old = await db.query<{ status: string }>("select status from workspace_invitations");
    expect(old.rows[0]!.status).toBe("revoked");
    await db.query(invite, [W, ids.owner, "planted"]);
    await expect(as(db, "viewer", "select accept_workspace_invitation('planted')")).rejects.toThrow(
      /no longer valid/,
    );
  });
});

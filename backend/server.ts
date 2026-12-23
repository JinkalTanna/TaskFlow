import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import Database from "better-sqlite3";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import Fastify from "fastify";

const port = Number(process.env.API_PORT ?? 8787);
const databasePath = resolve(process.env.DATABASE_PATH ?? "backend/data/taskflow.db");
mkdirSync(dirname(databasePath), { recursive: true });

const db = new Database(databasePath);
db.pragma("journal_mode = WAL");
db.exec(`
  create table if not exists users (
    id text primary key, email text not null unique, password_hash text not null,
    name text not null, created_at text not null default current_timestamp
  );
  create table if not exists workspaces (
    id text primary key, name text not null, owner_id text not null references users(id),
    created_at text not null default current_timestamp
  );
  create table if not exists memberships (
    workspace_id text not null references workspaces(id) on delete cascade,
    user_id text not null references users(id) on delete cascade,
    role text not null check(role in ('Owner','Admin','Member','Viewer')),
    primary key (workspace_id, user_id)
  );
  create table if not exists projects (
    id text primary key, workspace_id text not null references workspaces(id) on delete cascade,
    key text not null, name text not null, description text not null default '',
    status text not null default 'planning', health text not null default 'on_track',
    created_at text not null default current_timestamp, unique(workspace_id, key)
  );
  create table if not exists tasks (
    id text primary key, workspace_id text not null references workspaces(id) on delete cascade,
    project_id text not null references projects(id) on delete cascade,
    title text not null, description text not null default '', status text not null default 'todo',
    priority text not null default 'medium', assignee_id text references users(id),
    due_date text, created_by text not null references users(id),
    created_at text not null default current_timestamp, updated_at text not null default current_timestamp
  );
  create index if not exists tasks_project_idx on tasks(project_id, status);
`);

const app = Fastify({ logger: true });
await app.register(cors, { origin: process.env.CORS_ORIGIN ?? "http://localhost:8080" });
await app.register(jwt, {
  secret: process.env.JWT_SECRET ?? "change-this-development-secret-before-production",
});

declare module "@fastify/jwt" {
  interface FastifyJWT {
    user: { id: string };
  }
}

type Credentials = { email?: string; password?: string; name?: string };
type ProjectInput = {
  id?: string;
  name?: string;
  key?: string;
  description?: string;
  status?: string;
  health?: string;
};
type TaskInput = {
  id?: string;
  projectId?: string;
  title?: string;
  description?: string;
  status?: string;
  priority?: string;
  assigneeId?: string | null;
  dueDate?: string | null;
};

const id = () => randomBytes(16).toString("hex");
const hash = (password: string) => {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
};
const matches = (password: string, encoded: string) => {
  const [salt, stored] = encoded.split(":");
  if (!salt || !stored) return false;
  const value = scryptSync(password, salt, 64).toString("hex");
  return timingSafeEqual(Buffer.from(value, "hex"), Buffer.from(stored, "hex"));
};
const workspaceFor = (userId: string) =>
  db.prepare("select workspace_id from memberships where user_id = ? limit 1").get(userId) as
    { workspace_id: string } | undefined;
const requireAuth = async (request: { jwtVerify: () => Promise<void> }) => request.jwtVerify();

app.get("/health", async () => ({ status: "ok", database: "sqlite" }));

app.post<{ Body: Credentials }>("/auth/register", async (request, reply) => {
  const { email, password, name } = request.body;
  if (!email?.includes("@") || !password || password.length < 8 || !name?.trim()) {
    return reply
      .code(400)
      .send({ error: "Name, a valid email, and an 8-character password are required." });
  }
  if (db.prepare("select 1 from users where email = ?").get(email.toLowerCase())) {
    return reply.code(409).send({ error: "An account already exists for this email." });
  }
  const userId = id();
  const workspaceId = id();
  const create = db.transaction(() => {
    db.prepare("insert into users (id,email,password_hash,name) values (?,?,?,?)").run(
      userId,
      email.toLowerCase(),
      hash(password),
      name.trim(),
    );
    db.prepare("insert into workspaces (id,name,owner_id) values (?,?,?)").run(
      workspaceId,
      `${name.trim()}'s workspace`,
      userId,
    );
    db.prepare("insert into memberships (workspace_id,user_id,role) values (?,?,'Owner')").run(
      workspaceId,
      userId,
    );
  });
  create();
  const token = await reply.jwtSign({ id: userId });
  return reply.code(201).send({
    token,
    user: { id: userId, email: email.toLowerCase(), name: name.trim() },
    workspaceId,
  });
});

app.post<{ Body: Credentials }>("/auth/login", async (request, reply) => {
  const { email, password } = request.body;
  const user = email
    ? (db.prepare("select * from users where email = ?").get(email.toLowerCase()) as
        { id: string; email: string; name: string; password_hash: string } | undefined)
    : undefined;
  if (!user || !password || !matches(password, user.password_hash))
    return reply.code(401).send({ error: "Invalid email or password." });
  const token = await reply.jwtSign({ id: user.id });
  return {
    token,
    user: { id: user.id, email: user.email, name: user.name },
    workspaceId: workspaceFor(user.id)?.workspace_id ?? null,
  };
});

app.get("/api/bootstrap", { preHandler: requireAuth }, async (request, reply) => {
  const workspace = workspaceFor(request.user.id);
  if (!workspace) return reply.code(404).send({ error: "Workspace not found." });
  return {
    workspaceId: workspace.workspace_id,
    workspace: db
      .prepare("select id, name, plan from workspaces where id = ?")
      .get(workspace.workspace_id),
    user: db.prepare("select id, email, name from users where id = ?").get(request.user.id),
    projects: db
      .prepare("select * from projects where workspace_id = ? order by created_at desc")
      .all(workspace.workspace_id),
    tasks: db
      .prepare("select * from tasks where workspace_id = ? order by created_at desc")
      .all(workspace.workspace_id),
  };
});

app.post<{ Body: ProjectInput }>(
  "/api/projects",
  { preHandler: requireAuth },
  async (request, reply) => {
    const workspace = workspaceFor(request.user.id);
    const input = request.body;
    if (!workspace || !input.name?.trim() || !input.key?.trim())
      return reply.code(400).send({ error: "Project name and key are required." });
    const project = {
      id: input.id ?? id(),
      workspaceId: workspace.workspace_id,
      key: input.key.trim().toUpperCase(),
      name: input.name.trim(),
      description: input.description ?? "",
      status: input.status ?? "planning",
      health: input.health ?? "on_track",
    };
    try {
      db.prepare(
        "insert into projects (id,workspace_id,key,name,description,status,health) values (@id,@workspaceId,@key,@name,@description,@status,@health)",
      ).run(project);
    } catch {
      return reply.code(409).send({ error: "That project key is already used." });
    }
    return reply.code(201).send(project);
  },
);

app.patch<{ Params: { id: string }; Body: ProjectInput }>(
  "/api/projects/:id",
  { preHandler: requireAuth },
  async (request, reply) => {
    const workspace = workspaceFor(request.user.id);
    if (!workspace) return reply.code(404).send({ error: "Workspace not found." });
    const existing = db
      .prepare("select * from projects where id = ? and workspace_id = ?")
      .get(request.params.id, workspace.workspace_id) as Record<string, unknown> | undefined;
    if (!existing) return reply.code(404).send({ error: "Project not found." });
    const input = request.body;
    const project = {
      id: request.params.id,
      workspaceId: workspace.workspace_id,
      key: input.key?.trim().toUpperCase() || existing.key,
      name: input.name?.trim() || existing.name,
      description: input.description ?? existing.description,
      status: input.status ?? existing.status,
      health: input.health ?? existing.health,
    };
    try {
      db.prepare(
        "update projects set key=@key,name=@name,description=@description,status=@status,health=@health where id=@id and workspace_id=@workspaceId",
      ).run(project);
    } catch {
      return reply.code(409).send({ error: "That project key is already used." });
    }
    return db.prepare("select * from projects where id = ?").get(request.params.id);
  },
);

app.delete<{ Params: { id: string } }>(
  "/api/projects/:id",
  { preHandler: requireAuth },
  async (request, reply) => {
    const workspace = workspaceFor(request.user.id);
    if (!workspace) return reply.code(404).send({ error: "Workspace not found." });
    const result = db
      .prepare("delete from projects where id = ? and workspace_id = ?")
      .run(request.params.id, workspace.workspace_id);
    return result.changes
      ? reply.code(204).send()
      : reply.code(404).send({ error: "Project not found." });
  },
);

app.post<{ Body: TaskInput }>("/api/tasks", { preHandler: requireAuth }, async (request, reply) => {
  const workspace = workspaceFor(request.user.id);
  const input = request.body;
  if (!workspace || !input.projectId || !input.title?.trim())
    return reply.code(400).send({ error: "Project and task title are required." });
  const project = db
    .prepare("select id from projects where id = ? and workspace_id = ?")
    .get(input.projectId, workspace.workspace_id);
  if (!project) return reply.code(404).send({ error: "Project not found." });
  const task = {
    id: input.id ?? id(),
    workspaceId: workspace.workspace_id,
    projectId: input.projectId,
    title: input.title.trim(),
    description: input.description ?? "",
    status: input.status ?? "todo",
    priority: input.priority ?? "medium",
    assigneeId: input.assigneeId ?? null,
    dueDate: input.dueDate ?? null,
    createdBy: request.user.id,
  };
  db.prepare(
    "insert into tasks (id,workspace_id,project_id,title,description,status,priority,assignee_id,due_date,created_by) values (@id,@workspaceId,@projectId,@title,@description,@status,@priority,@assigneeId,@dueDate,@createdBy)",
  ).run(task);
  return reply.code(201).send(task);
});

app.patch<{ Params: { id: string }; Body: TaskInput }>(
  "/api/tasks/:id",
  { preHandler: requireAuth },
  async (request, reply) => {
    const workspace = workspaceFor(request.user.id);
    if (!workspace) return reply.code(404).send({ error: "Workspace not found." });
    const existing = db
      .prepare("select * from tasks where id = ? and workspace_id = ?")
      .get(request.params.id, workspace.workspace_id) as Record<string, unknown> | undefined;
    if (!existing) return reply.code(404).send({ error: "Task not found." });
    const input = request.body;
    const updated = {
      title: input.title?.trim() || existing.title,
      description: input.description ?? existing.description,
      status: input.status ?? existing.status,
      priority: input.priority ?? existing.priority,
      assigneeId: input.assigneeId === undefined ? existing.assignee_id : input.assigneeId,
      dueDate: input.dueDate === undefined ? existing.due_date : input.dueDate,
      id: request.params.id,
      workspaceId: workspace.workspace_id,
    };
    db.prepare(
      "update tasks set title=@title, description=@description, status=@status, priority=@priority, assignee_id=@assigneeId, due_date=@dueDate, updated_at=current_timestamp where id=@id and workspace_id=@workspaceId",
    ).run(updated);
    return db.prepare("select * from tasks where id = ?").get(request.params.id);
  },
);

app.delete<{ Params: { id: string } }>(
  "/api/tasks/:id",
  { preHandler: requireAuth },
  async (request, reply) => {
    const workspace = workspaceFor(request.user.id);
    if (!workspace) return reply.code(404).send({ error: "Workspace not found." });
    const result = db
      .prepare("delete from tasks where id = ? and workspace_id = ?")
      .run(request.params.id, workspace.workspace_id);
    return result.changes
      ? reply.code(204).send()
      : reply.code(404).send({ error: "Task not found." });
  },
);

app.listen({ port, host: "127.0.0.1" }).catch((error) => {
  app.log.error(error);
  process.exit(1);
});

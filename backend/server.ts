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
  create table if not exists commitments (
    id text primary key, workspace_id text not null references workspaces(id) on delete cascade,
    project_id text references projects(id) on delete cascade, title text not null,
    owner_id text references users(id), due_date text, status text not null default 'open',
    confidence integer not null default 50 check(confidence between 0 and 100),
    evidence text not null default '', created_at text not null default current_timestamp,
    updated_at text not null default current_timestamp
  );
  create table if not exists assumptions (
    id text primary key, workspace_id text not null references workspaces(id) on delete cascade,
    project_id text references projects(id) on delete cascade, statement text not null,
    owner_id text references users(id), review_date text, status text not null default 'active',
    impact text not null default 'medium', created_at text not null default current_timestamp
  );
  create table if not exists decisions (
    id text primary key, workspace_id text not null references workspaces(id) on delete cascade,
    project_id text references projects(id) on delete cascade, title text not null,
    rationale text not null default '', owner_id text references users(id), decided_at text not null default current_timestamp,
    review_date text, created_at text not null default current_timestamp
  );
  create table if not exists email_events (
    id text primary key, workspace_id text references workspaces(id) on delete set null,
    recipient text not null, kind text not null, subject text not null,
    status text not null check(status in ('sent','skipped','failed')),
    provider_id text, error_message text, created_at text not null default current_timestamp
  );
  create index if not exists tasks_project_idx on tasks(project_id, status);
  create index if not exists commitments_workspace_idx on commitments(workspace_id, status);
`);

// Lightweight migration for databases created by earlier TaskFlow versions.
// SQLite has no portable ADD COLUMN IF NOT EXISTS, so a duplicate-column error is safe to ignore.
try {
  db.exec("alter table workspaces add column plan text not null default 'Starter'");
} catch (error) {
  if (!(error instanceof Error) || !error.message.includes("duplicate column name")) throw error;
}

const app = Fastify({ logger: true });
await app.register(cors, {
  origin: (origin, callback) => {
    const configuredOrigin = process.env.CORS_ORIGIN;
    if (
      !origin ||
      origin === configuredOrigin ||
      /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)
    ) {
      callback(null, true);
      return;
    }
    callback(new Error("Origin is not allowed by TaskFlow API CORS policy"), false);
  },
});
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
type CommitmentInput = {
  id?: string;
  projectId?: string | null;
  title?: string;
  ownerId?: string | null;
  dueDate?: string | null;
  status?: string;
  confidence?: number;
  evidence?: string;
};
type AssumptionInput = {
  id?: string;
  projectId?: string | null;
  statement?: string;
  ownerId?: string | null;
  reviewDate?: string | null;
  status?: string;
  impact?: string;
};
type DecisionInput = {
  id?: string;
  projectId?: string | null;
  title?: string;
  rationale?: string;
  ownerId?: string | null;
  reviewDate?: string | null;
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

type EmailMessage = {
  workspaceId: string | null;
  recipient: string;
  kind: "welcome" | "task_assigned" | "task_updated";
  subject: string;
  html: string;
};

async function sendEmail(message: EmailMessage) {
  const resendKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  const log = (status: "sent" | "skipped" | "failed", providerId?: string, errorMessage?: string) =>
    db
      .prepare(
        "insert into email_events (id,workspace_id,recipient,kind,subject,status,provider_id,error_message) values (?,?,?,?,?,?,?,?)",
      )
      .run(
        id(),
        message.workspaceId,
        message.recipient,
        message.kind,
        message.subject,
        status,
        providerId ?? null,
        errorMessage ?? null,
      );

  if (!resendKey || !from) {
    log("skipped", undefined, "RESEND_API_KEY or EMAIL_FROM is not configured");
    return;
  }
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from,
        to: [message.recipient],
        subject: message.subject,
        html: message.html,
      }),
    });
    const body = (await response.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!response.ok) {
      log("failed", undefined, body.message ?? `Resend request failed with ${response.status}`);
      return;
    }
    log("sent", body.id);
  } catch (error) {
    log(
      "failed",
      undefined,
      error instanceof Error ? error.message : "Unknown email delivery error",
    );
  }
}

function emailForUser(userId: string | null) {
  if (!userId) return undefined;
  return db.prepare("select name, email from users where id = ?").get(userId) as
    { name: string; email: string } | undefined;
}

async function notifyTaskAssignee(input: {
  workspaceId: string;
  taskTitle: string;
  assigneeId: string | null;
  actorId: string;
  type: "task_assigned" | "task_updated";
  status?: string;
}) {
  if (!input.assigneeId || input.assigneeId === input.actorId) return;
  const recipient = emailForUser(input.assigneeId);
  if (!recipient) return;
  const appUrl = process.env.APP_URL ?? "http://localhost:8080";
  const update =
    input.type === "task_assigned"
      ? "You have been assigned a task"
      : "A task assigned to you was updated";
  await sendEmail({
    workspaceId: input.workspaceId,
    recipient: recipient.email,
    kind: input.type,
    subject: `${update}: ${input.taskTitle}`,
    html: `<p>Hello ${recipient.name},</p><p>${update}: <strong>${input.taskTitle}</strong>${input.status ? ` (status: ${input.status})` : ""}.</p><p><a href="${appUrl}/tasks">Open TaskFlow</a></p>`,
  });
}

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
  await sendEmail({
    workspaceId,
    recipient: email.toLowerCase(),
    kind: "welcome",
    subject: "Welcome to TaskFlow",
    html: `<p>Hello ${name.trim()},</p><p>Your TaskFlow workspace is ready. You can now create projects, tasks, commitments, and decisions.</p>`,
  });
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
    commitments: db
      .prepare(
        "select * from commitments where workspace_id = ? order by due_date asc, created_at desc",
      )
      .all(workspace.workspace_id),
    assumptions: db
      .prepare(
        "select * from assumptions where workspace_id = ? order by review_date asc, created_at desc",
      )
      .all(workspace.workspace_id),
    decisions: db
      .prepare("select * from decisions where workspace_id = ? order by decided_at desc")
      .all(workspace.workspace_id),
  };
});

function workspaceInput(userId: string) {
  const workspace = workspaceFor(userId);
  if (!workspace) throw new Error("Workspace not found.");
  return workspace.workspace_id;
}

app.post<{ Body: CommitmentInput }>(
  "/api/commitments",
  { preHandler: requireAuth },
  async (request, reply) => {
    const input = request.body;
    if (!input.title?.trim())
      return reply.code(400).send({ error: "A commitment title is required." });
    const workspaceId = workspaceInput(request.user.id);
    const record = {
      id: input.id ?? id(),
      workspaceId,
      projectId: input.projectId ?? null,
      title: input.title.trim(),
      ownerId: input.ownerId ?? request.user.id,
      dueDate: input.dueDate ?? null,
      status: input.status ?? "open",
      confidence: Math.max(0, Math.min(100, Number(input.confidence ?? 50))),
      evidence: input.evidence ?? "",
    };
    db.prepare(
      "insert into commitments (id,workspace_id,project_id,title,owner_id,due_date,status,confidence,evidence) values (@id,@workspaceId,@projectId,@title,@ownerId,@dueDate,@status,@confidence,@evidence)",
    ).run(record);
    return reply.code(201).send(record);
  },
);

app.post<{ Body: AssumptionInput }>(
  "/api/assumptions",
  { preHandler: requireAuth },
  async (request, reply) => {
    const input = request.body;
    if (!input.statement?.trim())
      return reply.code(400).send({ error: "An assumption is required." });
    const workspaceId = workspaceInput(request.user.id);
    const record = {
      id: input.id ?? id(),
      workspaceId,
      projectId: input.projectId ?? null,
      statement: input.statement.trim(),
      ownerId: input.ownerId ?? request.user.id,
      reviewDate: input.reviewDate ?? null,
      status: input.status ?? "active",
      impact: input.impact ?? "medium",
    };
    db.prepare(
      "insert into assumptions (id,workspace_id,project_id,statement,owner_id,review_date,status,impact) values (@id,@workspaceId,@projectId,@statement,@ownerId,@reviewDate,@status,@impact)",
    ).run(record);
    return reply.code(201).send(record);
  },
);

app.post<{ Body: DecisionInput }>(
  "/api/decisions",
  { preHandler: requireAuth },
  async (request, reply) => {
    const input = request.body;
    if (!input.title?.trim())
      return reply.code(400).send({ error: "A decision title is required." });
    const workspaceId = workspaceInput(request.user.id);
    const record = {
      id: input.id ?? id(),
      workspaceId,
      projectId: input.projectId ?? null,
      title: input.title.trim(),
      rationale: input.rationale ?? "",
      ownerId: input.ownerId ?? request.user.id,
      reviewDate: input.reviewDate ?? null,
    };
    db.prepare(
      "insert into decisions (id,workspace_id,project_id,title,rationale,owner_id,review_date) values (@id,@workspaceId,@projectId,@title,@rationale,@ownerId,@reviewDate)",
    ).run(record);
    return reply.code(201).send(record);
  },
);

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
  await notifyTaskAssignee({
    workspaceId: task.workspaceId,
    taskTitle: task.title,
    assigneeId: task.assigneeId,
    actorId: request.user.id,
    type: "task_assigned",
    status: task.status,
  });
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
    if (updated.assigneeId !== existing.assignee_id) {
      await notifyTaskAssignee({
        workspaceId: workspace.workspace_id,
        taskTitle: String(updated.title),
        assigneeId: updated.assigneeId as string | null,
        actorId: request.user.id,
        type: "task_assigned",
        status: String(updated.status),
      });
    } else if (updated.status !== existing.status) {
      await notifyTaskAssignee({
        workspaceId: workspace.workspace_id,
        taskTitle: String(updated.title),
        assigneeId: updated.assigneeId as string | null,
        actorId: request.user.id,
        type: "task_updated",
        status: String(updated.status),
      });
    }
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

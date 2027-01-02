import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import type { Session } from "@supabase/supabase-js";
import type {
  Activity,
  Assumption,
  AppNotification,
  Commitment,
  Decision,
  MemberRole,
  NotificationPreferences,
  Project,
  ProjectHealth,
  ProjectStatus,
  Task,
  TaskFile,
  TaskPriority,
  TaskStatus,
  User,
  Workspace,
  WorkspaceInvitation,
} from "@/data/types";
import {
  acceptWorkspaceInvitation,
  assumptionFromRow,
  commitmentFromRow,
  decisionFromRow,
  fileFromRow,
  getAccessToken,
  initialsFor,
  invitationFromRow,
  loadNotifications,
  loadWorkspaceData,
  milestoneFromRow,
  notificationFromRow,
  preferenceColumns,
  projectFromRow,
  taskFromRow,
  taskKey,
  type NotificationRow,
} from "@/lib/api";
import {
  sendProjectInviteEmailFn,
  sendTaskNotificationEmailFn,
  sendWelcomeEmailFn,
  sendLoginEmailFn,
  sendCommentEmailFn,
} from "@/lib/email-actions";
import { requireSupabase, supabase } from "@/lib/supabase";

export type Theme = "light" | "dark" | "system";
export type SyncState = "idle" | "saving" | "saved" | "error";
export type AuthStatus = "loading" | "signed_in" | "signed_out";

export interface NewTaskInput {
  title: string;
  description?: string;
  projectId: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string | null;
  dueDate: string | null;
  startDate?: string | null;
  estimateHours?: number;
  labels?: string[];
  recurrence?: Task["recurrence"];
}

export interface NewProjectInput {
  name: string;
  key: string;
  description?: string;
  status?: ProjectStatus;
  health?: ProjectHealth;
  ownerId?: string;
  /** `yyyy-MM-dd` or empty. */
  startDate?: string;
  dueDate?: string;
  milestones?: { title: string; date?: string }[];
}

export type TaskPatch = Partial<
  Pick<
    Task,
    | "title"
    | "description"
    | "projectId"
    | "status"
    | "priority"
    | "assigneeId"
    | "startDate"
    | "dueDate"
    | "estimateHours"
    | "labels"
    | "recurrence"
    | "parentTaskId"
  >
>;

export type ProjectPatch = Partial<
  Pick<
    Project,
    "name" | "key" | "description" | "status" | "health" | "ownerId" | "startDate" | "dueDate"
  >
>;

export type CommitmentPatch = Partial<Pick<Commitment, "status" | "confidence" | "evidence">>;

interface UiState {
  openTaskId: string | null;
  openTask: (id: string | null) => void;
  newTaskOpen: boolean;
  setNewTaskOpen: (v: boolean, defaults?: Partial<NewTaskInput>) => void;
  newTaskDefaults: Partial<NewTaskInput>;
  paletteOpen: boolean;
  setPaletteOpen: (v: boolean) => void;
  aiOpen: boolean;
  setAiOpen: (v: boolean) => void;
}

interface DataState {
  authStatus: AuthStatus;
  users: User[];
  currentUser: User;
  canEdit: boolean;
  isAdmin: boolean;
  workspaces: Workspace[];
  workspaceId: string;
  invitations: WorkspaceInvitation[];
  projects: Project[];
  tasks: Task[];
  labels: string[];
  files: TaskFile[];
  activities: Activity[];
  notifications: AppNotification[];
  notificationPreferences: NotificationPreferences;
  commitments: Commitment[];
  assumptions: Assumption[];
  decisions: Decision[];
  theme: Theme;
  setTheme: (t: Theme) => void;
  sync: SyncState;
  isHydrating: boolean;
  loadError: string | null;
  retry: () => void;
  offline: boolean;
}

type AppState = DataState & Actions & UiState;
type Actions = ReturnType<typeof createActions>;

const AppContext = createContext<AppState | null>(null);

const WORKSPACE_KEY = "tfp-workspace";
const THEME_KEY = "tfp-theme";
const WELCOME_KEY = "tfp-welcome-sent";
const MAX_FILE_BYTES = 25 * 1024 * 1024;

const defaultNotificationPreferences: NotificationPreferences = {
  taskAssignmentEmails: true,
  projectInvitationEmails: true,
  deadlineReminderEmails: true,
  taskUpdateEmails: false,
  commentEmails: true,
  inAppNotifications: true,
};

/** State whose latest value is also readable synchronously from async actions. */
function useRefState<T>(initial: T) {
  const [state, setState] = useState(initial);
  const ref = useRef(initial);
  const set = useCallback((next: T | ((prev: T) => T)) => {
    ref.current = typeof next === "function" ? (next as (prev: T) => T)(ref.current) : next;
    setState(ref.current);
  }, []);
  return [state, set, ref] as const;
}

type Setter<T> = (next: T | ((prev: T) => T)) => void;
type Slot<T> = { set: Setter<T>; ref: MutableRefObject<T> };

interface Env {
  userId: MutableRefObject<string>;
  workspaceId: Slot<string>;
  workspaces: Slot<Workspace[]>;
  users: Slot<User[]>;
  invitations: Slot<WorkspaceInvitation[]>;
  projects: Slot<Project[]>;
  tasks: Slot<Task[]>;
  files: Slot<TaskFile[]>;
  activities: Slot<Activity[]>;
  notifications: Slot<AppNotification[]>;
  preferences: Slot<NotificationPreferences>;
  commitments: Slot<Commitment[]>;
  assumptions: Slot<Assumption[]>;
  decisions: Slot<Decision[]>;
  /** Last task rows confirmed by the server, used to roll back failed edits. */
  confirmed: MutableRefObject<Map<string, Task>>;
  setSync: (s: SyncState) => void;
  closeTask: (id: string) => void;
  reload: (preferredWorkspaceId?: string) => void;
}

const describeError = (error: unknown) => {
  const message = error instanceof Error ? error.message : String(error ?? "");
  if (typeof navigator !== "undefined" && !navigator.onLine) return "You're offline.";
  if (/failed to fetch|network/i.test(message)) return "Can't reach the server.";
  if (/row-level security|permission denied|coerce|JSON object requested/i.test(message)) {
    return "You don't have permission, or the item no longer exists.";
  }
  return message || "Please try again.";
};

type DbError = { message: string; code?: string };
type DbResult = { data: unknown; error: DbError | null };

class DatabaseError extends Error {
  code: string;
  constructor(error: DbError) {
    super(error.message);
    this.code = error.code ?? "";
  }
}

/** Supabase builders are lazy and resolve with `{ error }`; this sends and throws. */
async function run<T>(query: PromiseLike<DbResult>): Promise<T> {
  const { data, error } = await query;
  if (error) throw new DatabaseError(error);
  return data as T;
}

/** RLS hides rows instead of failing, so writes must confirm something changed. */
async function affected(query: PromiseLike<DbResult>) {
  const rows = await run<unknown[] | null>(query);
  if (!rows?.length) throw new Error("You don't have permission, or the item no longer exists.");
}

const db = () => requireSupabase();

async function removeStoredObjects(paths: string[]) {
  if (!paths.length) return;
  const { error } = await db().storage.from("task-files").remove(paths);
  if (error)
    toast.warning("Some stored files couldn't be removed.", { description: error.message });
}

/** Emails are best-effort and only ever sent after the related write succeeded. */
async function sendEmail(send: (accessToken: string) => Promise<unknown>): Promise<unknown> {
  try {
    const accessToken = await getAccessToken();
    return accessToken ? await send(accessToken) : null;
  } catch {
    return null;
  }
}

function createActions(env: Env) {
  const queues = new Map<string, Promise<unknown>>();
  const pendingPatches = new Map<string, { patch: TaskPatch; promise: Promise<void> }>();
  let pending = 0;
  let sawFailure = false;

  /** Runs jobs that share a key strictly one after another. */
  function enqueue<T>(key: string, job: () => Promise<T>): Promise<T> {
    const previous = queues.get(key) ?? Promise.resolve();
    const next = previous.catch(() => {}).then(job);
    queues.set(key, next);
    const cleanup = () => {
      if (queues.get(key) === next) queues.delete(key);
    };
    next.then(cleanup, cleanup);
    return next;
  }

  /** Reflects real pending and failed writes in `sync`. */
  async function track<T>(work: Promise<T>): Promise<T> {
    if (pending === 0) sawFailure = false;
    pending += 1;
    env.setSync("saving");
    try {
      return await work;
    } catch (error) {
      sawFailure = true;
      throw error;
    } finally {
      pending -= 1;
      if (pending === 0) env.setSync(sawFailure ? "error" : "saved");
    }
  }

  async function mutate(
    title: string,
    work: () => Promise<unknown>,
    rollback?: () => void,
    toastId?: string,
  ): Promise<boolean> {
    try {
      await track(work());
      return true;
    } catch (error) {
      rollback?.();
      toast.error(title, {
        description: describeError(error),
        ...(toastId ? { id: toastId } : {}),
      });
      return false;
    }
  }

  const myRole = () => env.users.ref.current.find((u) => u.id === env.userId.current)?.role;

  function canWrite() {
    const role = myRole();
    if (!role) toast.error("Your workspace is still loading.");
    else if (role === "Viewer") toast.error("You have view-only access to this workspace.");
    else return true;
    return false;
  }

  function canAdmin() {
    const role = myRole();
    if (role === "Owner" || role === "Admin") return true;
    toast.error("Only workspace owners and admins can do that.");
    return false;
  }

  const stillIn = (workspaceId: string) => env.workspaceId.ref.current === workspaceId;

  function logActivity(
    action: string,
    target: string,
    projectId: string | null,
    taskId: string | null,
  ) {
    const workspaceId = env.workspaceId.ref.current;
    const entry: Activity = {
      id: crypto.randomUUID(),
      actorId: env.userId.current,
      action,
      target,
      projectId,
      taskId,
      createdAt: new Date().toISOString(),
    };
    env.activities.set((prev) => [entry, ...prev]);
    // Best effort: the activities table is optional.
    void run(
      db().from("activities").insert({
        id: entry.id,
        workspace_id: workspaceId,
        actor_id: entry.actorId,
        action,
        target,
        project_id: projectId,
        task_id: taskId,
      }),
    ).catch(() => env.activities.set((prev) => prev.filter((a) => a.id !== entry.id)));
  }

  // ---- tasks ---------------------------------------------------------------

  const taskColumns: Record<keyof TaskPatch, string> = {
    title: "title",
    description: "description",
    projectId: "project_id",
    status: "status",
    priority: "priority",
    assigneeId: "assignee_id",
    startDate: "start_date",
    dueDate: "due_date",
    estimateHours: "estimate_hours",
    labels: "labels",
    recurrence: "recurrence",
    parentTaskId: "parent_task_id",
  };

  const editTask = (id: string, change: (task: Task) => Task) =>
    env.tasks.set((prev) => prev.map((t) => (t.id === id ? change(t) : t)));

  function afterTaskWrite(task: Task, before: Task | undefined, patch: TaskPatch) {
    const me = env.userId.current;
    const completed = task.status === "completed" && before?.status !== "completed";
    if (completed) logActivity("completed task", task.title, task.projectId, task.id);

    let type: "task_assigned" | "task_reassigned" | "task_updated" | "task_completed" | null = null;
    if (patch.assigneeId && patch.assigneeId !== before?.assigneeId) {
      type = before?.assigneeId ? "task_reassigned" : "task_assigned";
    } else if (completed) {
      type = "task_completed";
    } else if (
      before &&
      (before.status !== task.status ||
        before.priority !== task.priority ||
        before.dueDate !== task.dueDate)
    ) {
      type = "task_updated";
    }
    // Only the assignee is emailed, and never about their own change.
    if (!type || !task.assigneeId || task.assigneeId === me) return;
    const kind = type;
    void sendEmail((accessToken) =>
      sendTaskNotificationEmailFn({ data: { accessToken, taskId: task.id, type: kind } }),
    );
  }

  function revertTask(id: string, patch: TaskPatch) {
    const saved = env.confirmed.current.get(id);
    if (!saved) return;
    const newer = pendingPatches.get(id)?.patch ?? {};
    const restore = Object.fromEntries(
      (Object.keys(patch) as (keyof TaskPatch)[])
        .filter((key) => !(key in newer))
        .map((key) => [key, saved[key]]),
    ) as TaskPatch;
    editTask(id, (t) => ({ ...t, ...restore }));
  }

  /** Optimistic, ordered write. Edits made while a write is in flight are batched. */
  function writeTask(id: string, patch: TaskPatch): Promise<void> {
    editTask(id, (t) => ({ ...t, ...patch, updatedAt: new Date().toISOString() }));
    const queued = pendingPatches.get(id);
    if (queued) {
      Object.assign(queued.patch, patch);
      return queued.promise;
    }
    const entry = { patch: { ...patch }, promise: Promise.resolve() };
    pendingPatches.set(id, entry);
    entry.promise = enqueue(`task:${id}`, async () => {
      pendingPatches.delete(id);
      const body: Record<string, unknown> = {};
      for (const key of Object.keys(entry.patch) as (keyof TaskPatch)[]) {
        const value = entry.patch[key];
        // A blank title is an edit in progress; the database rejects it.
        if (value === undefined || (key === "title" && !String(value).trim())) continue;
        body[taskColumns[key]] =
          (key === "startDate" || key === "dueDate") && !value ? null : value;
      }
      if (!Object.keys(body).length) return;
      const before = env.confirmed.current.get(id);
      try {
        const row = await run<Parameters<typeof taskFromRow>[0]>(
          db().from("tasks").update(body).eq("id", id).select().single(),
        );
        const saved = taskFromRow(row);
        env.confirmed.current.set(id, saved);
        afterTaskWrite(saved, before, entry.patch);
      } catch (error) {
        revertTask(id, entry.patch);
        throw error;
      }
    });
    return entry.promise;
  }

  function updateTask(id: string, patch: TaskPatch): Promise<boolean> {
    if (!canWrite()) return Promise.resolve(false);
    return mutate("Failed to update task", () => writeTask(id, patch), undefined, `task-${id}`);
  }

  async function bulkUpdate(ids: string[], patch: TaskPatch): Promise<boolean> {
    if (!canWrite()) return false;
    return mutate("Some tasks couldn't be updated", async () => {
      const results = await Promise.allSettled(ids.map((id) => writeTask(id, patch)));
      const failure = results.find((r) => r.status === "rejected");
      if (failure) throw failure.reason;
    });
  }

  function removeTask(id: string): Promise<void> {
    const index = env.tasks.ref.current.findIndex((t) => t.id === id);
    const task = env.tasks.ref.current[index];
    if (!task) return Promise.resolve();
    const workspaceId = env.workspaceId.ref.current;
    env.tasks.set((prev) => prev.filter((t) => t.id !== id));
    env.closeTask(id);
    return enqueue(`task:${id}`, async () => {
      try {
        await affected(db().from("tasks").delete().eq("id", id).select("id"));
      } catch (error) {
        if (stillIn(workspaceId)) {
          env.tasks.set((prev) => [...prev.slice(0, index), task, ...prev.slice(index)]);
        }
        throw error;
      }
      env.confirmed.current.delete(id);
      // The file rows cascade with the task; their storage objects do not.
      const attached = env.files.ref.current.filter((f) => f.taskId === id);
      env.files.set((prev) => prev.filter((f) => f.taskId !== id));
      await removeStoredObjects(attached.flatMap((f) => (f.storagePath ? [f.storagePath] : [])));
    });
  }

  function deleteTask(id: string): Promise<boolean> {
    if (!canWrite()) return Promise.resolve(false);
    return mutate("Failed to delete task", () => removeTask(id));
  }

  async function bulkDelete(ids: string[]): Promise<boolean> {
    if (!canWrite()) return false;
    return mutate("Some tasks couldn't be deleted", async () => {
      const results = await Promise.allSettled(ids.map(removeTask));
      const failure = results.find((r) => r.status === "rejected");
      if (failure) throw failure.reason;
    });
  }

  async function insertTask(input: NewTaskInput, project: Project): Promise<Task | null> {
    const workspaceId = env.workspaceId.ref.current;
    let created: Task | null = null;
    await mutate("Failed to create task", async () => {
      const row = await run<Parameters<typeof taskFromRow>[0]>(
        db()
          .from("tasks")
          .insert({
            workspace_id: workspaceId,
            project_id: project.id,
            title: input.title.trim(),
            description: input.description ?? "",
            status: input.status,
            priority: input.priority,
            assignee_id: input.assigneeId || null,
            created_by: env.userId.current,
            start_date: input.startDate || null,
            due_date: input.dueDate || null,
            estimate_hours: Math.max(0, input.estimateHours ?? 0),
            labels: input.labels ?? [],
            recurrence: input.recurrence ?? "none",
          })
          .select()
          .single(),
      );
      created = taskFromRow(row, project.key);
    });
    const task = created as Task | null;
    if (!task || !stillIn(workspaceId)) return task;
    env.confirmed.current.set(task.id, task);
    env.tasks.set((prev) => [task, ...prev]);
    logActivity("created task", task.title, task.projectId, task.id);
    if (task.assigneeId && task.assigneeId !== env.userId.current) {
      void sendEmail((accessToken) =>
        sendTaskNotificationEmailFn({
          data: { accessToken, taskId: task.id, type: "task_assigned" },
        }),
      );
    }
    return task;
  }

  async function createTask(input: NewTaskInput): Promise<Task | null> {
    if (!canWrite()) return null;
    const project = env.projects.ref.current.find((p) => p.id === input.projectId);
    if (!project) {
      toast.error("Choose a project", { description: "Create a project before adding tasks." });
      return null;
    }
    if (!input.title.trim()) {
      toast.error("Task title is required.");
      return null;
    }
    return insertTask(input, project);
  }

  async function duplicateTask(id: string): Promise<Task | null> {
    if (!canWrite()) return null;
    const source = env.tasks.ref.current.find((t) => t.id === id);
    const project = env.projects.ref.current.find((p) => p.id === source?.projectId);
    if (!source || !project) return null;
    const copy = await insertTask(
      {
        ...source,
        title: `${source.title} (copy)`.slice(0, 500),
        assigneeId: env.users.ref.current.some((u) => u.id === source.assigneeId)
          ? source.assigneeId
          : null,
      },
      project,
    );
    if (!copy || !source.subtasks.length) return copy;
    const subtasks = source.subtasks.map((s) => ({ ...s, id: crypto.randomUUID() }));
    const saved = await mutate("Task copied, but its subtasks weren't", () =>
      run(
        db()
          .from("task_subtasks")
          .insert(subtasks.map((s, position) => ({ ...s, task_id: copy.id, position }))),
      ),
    );
    if (!saved) return copy;
    editTask(copy.id, (t) => ({ ...t, subtasks }));
    return { ...copy, subtasks };
  }

  function addComment(taskId: string, body: string): Promise<boolean> {
    if (!body.trim() || !canWrite()) return Promise.resolve(false);
    const comment = {
      id: crypto.randomUUID(),
      authorId: env.userId.current,
      body: body.trim(),
      createdAt: new Date().toISOString(),
    };
    editTask(taskId, (t) => ({ ...t, comments: [...t.comments, comment] }));
    return mutate(
      "Failed to save comment",
      () =>
        enqueue(`task:${taskId}`, () =>
          run(
            db().from("task_comments").insert({
              id: comment.id,
              task_id: taskId,
              author_id: comment.authorId,
              body: comment.body,
            }),
          ),
        ),
      () =>
        editTask(taskId, (t) => ({
          ...t,
          comments: t.comments.filter((c) => c.id !== comment.id),
        })),
    ).then((saved) => {
      if (saved) {
        void sendEmail((accessToken) =>
          sendCommentEmailFn({ data: { accessToken, commentId: comment.id } }),
        );
      }
      return saved;
    });
  }

  function deleteComment(taskId: string, commentId: string): Promise<boolean> {
    const comment = env.tasks.ref.current
      .find((t) => t.id === taskId)
      ?.comments.find((c) => c.id === commentId);
    if (!comment) return Promise.resolve(false);
    editTask(taskId, (t) => ({ ...t, comments: t.comments.filter((c) => c.id !== commentId) }));
    return mutate(
      "Failed to delete comment",
      () => affected(db().from("task_comments").delete().eq("id", commentId).select("id")),
      () =>
        editTask(taskId, (t) => ({
          ...t,
          comments: [...t.comments, comment].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
        })),
    );
  }

  const setSubtaskDone = (taskId: string, subtaskId: string, done: boolean) =>
    editTask(taskId, (t) => ({
      ...t,
      subtasks: t.subtasks.map((s) => (s.id === subtaskId ? { ...s, done } : s)),
    }));

  function toggleSubtask(taskId: string, subtaskId: string): Promise<boolean> {
    const subtask = env.tasks.ref.current
      .find((t) => t.id === taskId)
      ?.subtasks.find((s) => s.id === subtaskId);
    if (!subtask || !canWrite()) return Promise.resolve(false);
    const done = !subtask.done;
    setSubtaskDone(taskId, subtaskId, done);
    return mutate(
      "Failed to update subtask",
      () =>
        enqueue(`subtask:${subtaskId}`, () =>
          affected(db().from("task_subtasks").update({ done }).eq("id", subtaskId).select("id")),
        ),
      () => setSubtaskDone(taskId, subtaskId, !done),
    );
  }

  function addSubtask(taskId: string, title: string): Promise<boolean> {
    const task = env.tasks.ref.current.find((t) => t.id === taskId);
    if (!task || !title.trim() || !canWrite()) return Promise.resolve(false);
    const subtask = { id: crypto.randomUUID(), title: title.trim(), done: false };
    const position = Math.floor(Date.now() / 1000);
    editTask(taskId, (t) => ({ ...t, subtasks: [...t.subtasks, subtask] }));
    return mutate(
      "Failed to add subtask",
      () =>
        enqueue(`subtask:${subtask.id}`, () =>
          run(
            db()
              .from("task_subtasks")
              .insert({ ...subtask, task_id: taskId, position }),
          ),
        ),
      () =>
        editTask(taskId, (t) => ({
          ...t,
          subtasks: t.subtasks.filter((s) => s.id !== subtask.id),
        })),
    );
  }

  function removeSubtask(taskId: string, subtaskId: string): Promise<boolean> {
    const list = env.tasks.ref.current.find((t) => t.id === taskId)?.subtasks ?? [];
    const index = list.findIndex((s) => s.id === subtaskId);
    const subtask = list[index];
    if (!subtask || !canWrite()) return Promise.resolve(false);
    editTask(taskId, (t) => ({ ...t, subtasks: t.subtasks.filter((s) => s.id !== subtaskId) }));
    return mutate(
      "Failed to remove subtask",
      () =>
        enqueue(`subtask:${subtaskId}`, () =>
          affected(db().from("task_subtasks").delete().eq("id", subtaskId).select("id")),
        ),
      () =>
        editTask(taskId, (t) => ({
          ...t,
          subtasks: [...t.subtasks.slice(0, index), subtask, ...t.subtasks.slice(index)],
        })),
    );
  }

  // ---- projects ------------------------------------------------------------

  const editProject = (id: string, change: (project: Project) => Project) =>
    env.projects.set((prev) => prev.map((p) => (p.id === id ? change(p) : p)));

  const keyTaken = (key: string, exceptId?: string) =>
    env.projects.ref.current.some(
      (p) => p.id !== exceptId && p.key.toUpperCase() === key.toUpperCase(),
    );

  const duplicateKeyMessage = (key: string) => `A project with the key ${key} already exists.`;

  async function createProject(input: NewProjectInput): Promise<Project | null> {
    if (!canWrite()) return null;
    const name = input.name.trim();
    const key = input.key.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!name || !key) {
      toast.error("Project name and key are required.");
      return null;
    }
    if (keyTaken(key)) {
      toast.error(duplicateKeyMessage(key));
      return null;
    }
    const workspaceId = env.workspaceId.ref.current;
    let created: Project | null = null;
    await mutate("Failed to create project", async () => {
      try {
        const row = await run<Parameters<typeof projectFromRow>[0]>(
          db()
            .from("projects")
            .insert({
              workspace_id: workspaceId,
              key,
              name,
              description: input.description?.trim() ?? "",
              status: input.status ?? "active",
              health: input.health ?? "on_track",
              owner_id: input.ownerId || env.userId.current,
              start_date: input.startDate || null,
              due_date: input.dueDate || null,
            })
            .select()
            .single(),
        );
        created = projectFromRow(row);
      } catch (error) {
        if (error instanceof DatabaseError && error.code === "23505") {
          throw new Error(duplicateKeyMessage(key));
        }
        throw error;
      }
    });
    const project = created as Project | null;
    if (!project || !stillIn(workspaceId)) return project;
    env.projects.set((prev) => [project, ...prev]);
    logActivity("created project", project.name, project.id, null);
    for (const milestone of input.milestones ?? []) {
      await addMilestone(project.id, milestone);
    }
    return env.projects.ref.current.find((p) => p.id === project.id) ?? project;
  }

  const projectColumns: Record<keyof ProjectPatch, string> = {
    name: "name",
    key: "key",
    description: "description",
    status: "status",
    health: "health",
    ownerId: "owner_id",
    startDate: "start_date",
    dueDate: "due_date",
  };

  function updateProject(id: string, patch: ProjectPatch): Promise<boolean> {
    const previous = env.projects.ref.current.find((p) => p.id === id);
    if (!previous || !canWrite()) return Promise.resolve(false);
    const next: ProjectPatch = { ...patch };
    if (next.key !== undefined) next.key = next.key.trim().toUpperCase();
    if (next.key === "" || (next.name !== undefined && !next.name.trim())) {
      toast.error("Project name and key are required.");
      return Promise.resolve(false);
    }
    if (next.key && keyTaken(next.key, id)) {
      toast.error(duplicateKeyMessage(next.key));
      return Promise.resolve(false);
    }
    const keys = (Object.keys(next) as (keyof ProjectPatch)[]).filter(
      (key) => next[key] !== undefined,
    );
    if (!keys.length) return Promise.resolve(true);
    const body = Object.fromEntries(
      keys.map((key) => [
        projectColumns[key],
        key === "startDate" || key === "dueDate" || key === "ownerId"
          ? next[key] || null
          : next[key],
      ]),
    );
    editProject(id, (p) => ({ ...p, ...next }));
    return mutate(
      "Failed to save project",
      () =>
        enqueue(`project:${id}`, () =>
          run(db().from("projects").update(body).eq("id", id).select("id").single()),
        ),
      () =>
        editProject(id, (p) => ({
          ...p,
          ...(Object.fromEntries(
            keys.filter((k) => p[k] === next[k]).map((k) => [k, previous[k]]),
          ) as ProjectPatch),
        })),
    );
  }

  async function deleteProject(id: string): Promise<boolean> {
    const project = env.projects.ref.current.find((p) => p.id === id);
    if (!project || !canWrite()) return false;
    const workspaceId = env.workspaceId.ref.current;
    const removedTasks = env.tasks.ref.current.filter((t) => t.projectId === id);
    env.projects.set((prev) => prev.filter((p) => p.id !== id));
    env.tasks.set((prev) => prev.filter((t) => t.projectId !== id));
    const ok = await mutate(
      "Failed to delete project",
      () => affected(db().from("projects").delete().eq("id", id).select("id")),
      () => {
        if (!stillIn(workspaceId)) return;
        env.projects.set((prev) => [project, ...prev]);
        env.tasks.set((prev) => [...removedTasks, ...prev]);
      },
    );
    if (!ok) return false;
    const attached = env.files.ref.current.filter((f) => f.projectId === id);
    env.files.set((prev) => prev.filter((f) => f.projectId !== id));
    env.commitments.set((prev) => prev.filter((c) => c.projectId !== id));
    env.assumptions.set((prev) => prev.filter((a) => a.projectId !== id));
    env.decisions.set((prev) => prev.filter((d) => d.projectId !== id));
    await removeStoredObjects(attached.flatMap((f) => (f.storagePath ? [f.storagePath] : [])));
    return true;
  }

  async function addMilestone(
    projectId: string,
    input: { title: string; date?: string },
  ): Promise<boolean> {
    const project = env.projects.ref.current.find((p) => p.id === projectId);
    if (!project || !input.title.trim() || !canWrite()) return false;
    const position = Math.floor(Date.now() / 1000);
    return mutate("Failed to add milestone", () =>
      enqueue(`project:${projectId}`, async () => {
        const row = await run<Parameters<typeof milestoneFromRow>[0]>(
          db()
            .from("project_milestones")
            .insert({
              project_id: projectId,
              title: input.title.trim(),
              due_date: input.date || null,
              position,
            })
            .select()
            .single(),
        );
        editProject(projectId, (p) => ({
          ...p,
          milestones: [...p.milestones, milestoneFromRow(row)],
        }));
      }),
    );
  }

  function toggleMilestone(projectId: string, milestoneId: string): Promise<boolean> {
    const milestone = env.projects.ref.current
      .find((p) => p.id === projectId)
      ?.milestones.find((m) => m.id === milestoneId);
    if (!milestone || !canWrite()) return Promise.resolve(false);
    const done = !milestone.done;
    const apply = (value: boolean) =>
      editProject(projectId, (p) => ({
        ...p,
        milestones: p.milestones.map((m) => (m.id === milestoneId ? { ...m, done: value } : m)),
      }));
    apply(done);
    return mutate(
      "Failed to update milestone",
      () =>
        enqueue(`milestone:${milestoneId}`, () =>
          affected(
            db().from("project_milestones").update({ done }).eq("id", milestoneId).select("id"),
          ),
        ),
      () => apply(!done),
    );
  }

  function removeMilestone(projectId: string, milestoneId: string): Promise<boolean> {
    const list = env.projects.ref.current.find((p) => p.id === projectId)?.milestones ?? [];
    const index = list.findIndex((m) => m.id === milestoneId);
    const milestone = list[index];
    if (!milestone || !canWrite()) return Promise.resolve(false);
    editProject(projectId, (p) => ({
      ...p,
      milestones: p.milestones.filter((m) => m.id !== milestoneId),
    }));
    return mutate(
      "Failed to remove milestone",
      () =>
        enqueue(`milestone:${milestoneId}`, () =>
          affected(db().from("project_milestones").delete().eq("id", milestoneId).select("id")),
        ),
      () =>
        editProject(projectId, (p) => ({
          ...p,
          milestones: [...p.milestones.slice(0, index), milestone, ...p.milestones.slice(index)],
        })),
    );
  }

  // ---- files ---------------------------------------------------------------

  async function uploadFile(
    file: File,
    target: { projectId: string; taskId?: string },
  ): Promise<TaskFile | null> {
    if (!canWrite()) return null;
    if (!env.projects.ref.current.some((p) => p.id === target.projectId)) {
      toast.error("Choose a project for this file.");
      return null;
    }
    if (file.size > MAX_FILE_BYTES) {
      toast.error("File too large", { description: "The maximum size is 25 MB." });
      return null;
    }
    const workspaceId = env.workspaceId.ref.current;
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-120) || "file";
    const path = `${workspaceId}/${crypto.randomUUID()}-${safeName}`;
    let uploaded: TaskFile | null = null;
    await mutate(`Failed to upload ${file.name}`, async () => {
      const bucket = db().storage.from("task-files");
      const { error } = await bucket.upload(path, file, { upsert: false });
      if (error) {
        throw new Error(
          /bucket not found/i.test(error.message)
            ? "File storage isn't set up yet: the 'task-files' bucket is missing."
            : error.message,
        );
      }
      try {
        const row = await run<Parameters<typeof fileFromRow>[0]>(
          db()
            .from("task_files")
            .insert({
              workspace_id: workspaceId,
              project_id: target.projectId,
              task_id: target.taskId ?? null,
              uploaded_by: env.userId.current,
              name: file.name,
              storage_path: path,
              content_type: file.type || "application/octet-stream",
              byte_size: file.size,
            })
            .select()
            .single(),
        );
        uploaded = fileFromRow(row);
      } catch (insertError) {
        await removeStoredObjects([path]);
        throw insertError;
      }
    });
    const result = uploaded as TaskFile | null;
    if (result && stillIn(workspaceId)) env.files.set((prev) => [result, ...prev]);
    return result;
  }

  async function getFileUrl(id: string): Promise<string | null> {
    const file = env.files.ref.current.find((f) => f.id === id);
    if (!file?.storagePath) return null;
    const { data, error } = await db()
      .storage.from("task-files")
      .createSignedUrl(file.storagePath, 600);
    if (error) {
      toast.error("Couldn't open file", { description: describeError(error) });
      return null;
    }
    return data.signedUrl;
  }

  async function removeFile(id: string): Promise<boolean> {
    const file = env.files.ref.current.find((f) => f.id === id);
    if (!file || !canWrite()) return false;
    const ok = await mutate("Failed to delete file", () =>
      affected(db().from("task_files").delete().eq("id", id).select("id")),
    );
    if (!ok) return false;
    env.files.set((prev) => prev.filter((f) => f.id !== id));
    if (file.storagePath) await removeStoredObjects([file.storagePath]);
    return true;
  }

  // ---- team ----------------------------------------------------------------

  async function inviteMember(input: { email: string; role: MemberRole }): Promise<boolean> {
    if (!canAdmin()) return false;
    const email = input.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error("Enter a valid email address.");
      return false;
    }
    if (input.role === "Owner") {
      toast.error("You can't invite another owner.");
      return false;
    }
    if (env.users.ref.current.some((u) => u.email.toLowerCase() === email)) {
      toast.error(`${email} is already a member.`);
      return false;
    }
    if (env.invitations.ref.current.some((i) => i.email.toLowerCase() === email)) {
      toast.error(`${email} already has a pending invitation.`, {
        description: "Revoke it first to send a new one.",
      });
      return false;
    }
    const workspaceId = env.workspaceId.ref.current;
    let created: WorkspaceInvitation | null = null;
    await mutate("Failed to create invitation", async () => {
      const row = await run<Parameters<typeof invitationFromRow>[0]>(
        db()
          .from("workspace_invitations")
          .insert({
            workspace_id: workspaceId,
            email,
            role: input.role,
            invited_by: env.userId.current,
          })
          .select("id, email, role, token, expires_at")
          .single(),
      );
      created = invitationFromRow(row);
    });
    const invitation = created as WorkspaceInvitation | null;
    if (!invitation) return false;
    if (stillIn(workspaceId)) env.invitations.set((prev) => [invitation, ...prev]);
    const result = (await sendEmail((accessToken) =>
      sendProjectInviteEmailFn({ data: { accessToken, invitationId: invitation.id } }),
    )) as { status?: string } | null;
    if (result?.status === "sent") toast.success(`Invitation emailed to ${email}`);
    else {
      toast.warning(`Invitation created for ${email}, but no email was sent`, {
        description: "Copy the invite link and share it yourself.",
      });
    }
    return true;
  }

  async function revokeInvitation(id: string): Promise<boolean> {
    if (!canAdmin()) return false;
    const ok = await mutate("Failed to revoke invitation", () =>
      affected(
        db().from("workspace_invitations").update({ status: "revoked" }).eq("id", id).select("id"),
      ),
    );
    if (ok) env.invitations.set((prev) => prev.filter((i) => i.id !== id));
    return ok;
  }

  async function changeRole(id: string, role: MemberRole): Promise<boolean> {
    if (!canAdmin()) return false;
    const target = env.users.ref.current.find((u) => u.id === id);
    if (!target || target.role === "Owner" || role === "Owner") {
      toast.error("The owner role can't be changed or assigned.");
      return false;
    }
    const workspaceId = env.workspaceId.ref.current;
    const ok = await mutate("Failed to change role", () =>
      affected(
        db()
          .from("workspace_members")
          .update({ role })
          .eq("workspace_id", workspaceId)
          .eq("user_id", id)
          .select("user_id"),
      ),
    );
    if (ok) {
      env.users.set((prev) => prev.map((u) => (u.id === id ? { ...u, role } : u)));
      if (id === env.userId.current) env.reload();
    }
    return ok;
  }

  /** Removes a teammate, or leaves the workspace when `id` is the current user. */
  async function removeMember(id: string): Promise<boolean> {
    const leaving = id === env.userId.current;
    if (!leaving && !canAdmin()) return false;
    if (env.users.ref.current.find((u) => u.id === id)?.role === "Owner") {
      toast.error("The workspace owner can't be removed.");
      return false;
    }
    const workspaceId = env.workspaceId.ref.current;
    const ok = await mutate(leaving ? "Failed to leave workspace" : "Failed to remove member", () =>
      affected(
        db()
          .from("workspace_members")
          .delete()
          .eq("workspace_id", workspaceId)
          .eq("user_id", id)
          .select("user_id"),
      ),
    );
    if (!ok) return false;
    if (leaving) {
      env.reload("");
      return true;
    }
    env.users.set((prev) => prev.filter((u) => u.id !== id));
    const open = env.tasks.ref.current
      .filter((t) => t.assigneeId === id && t.status !== "completed")
      .map((t) => t.id);
    if (open.length) await bulkUpdate(open, { assigneeId: null });
    return true;
  }

  /** Rejects with a readable message; on success the joined workspace becomes active. */
  async function acceptInvitation(token: string) {
    const result = await acceptWorkspaceInvitation(token);
    env.reload(result.workspace_id);
    return { workspaceId: result.workspace_id, role: result.role };
  }

  function setWorkspaceId(id: string) {
    if (id === env.workspaceId.ref.current) return;
    if (env.workspaces.ref.current.some((w) => w.id === id)) env.reload(id);
  }

  async function updateProfile(patch: {
    name?: string;
    title?: string;
    timezone?: string;
  }): Promise<boolean> {
    const userId = env.userId.current;
    const body: Record<string, string> = {};
    if (patch.name !== undefined) {
      const name = patch.name.trim();
      if (!name) {
        toast.error("Name is required.");
        return false;
      }
      body["name"] = name.slice(0, 100);
      body["initials"] = initialsFor(name);
    }
    if (patch.title !== undefined) body["title"] = patch.title.trim();
    if (patch.timezone !== undefined) body["timezone"] = patch.timezone.trim() || "UTC";
    const ok = await mutate("Failed to update profile", () =>
      affected(db().from("profiles").update(body).eq("id", userId).select("id")),
    );
    if (ok) {
      env.users.set((prev) =>
        prev.map((u) =>
          u.id === userId
            ? {
                ...u,
                name: body["name"] ?? u.name,
                initials: body["initials"] ?? u.initials,
                title: body["title"] ?? u.title,
                timezone: body["timezone"] ?? u.timezone,
              }
            : u,
        ),
      );
    }
    return ok;
  }

  // ---- notifications -------------------------------------------------------

  const setReadFlag = (ids: string[], read: boolean) =>
    env.notifications.set((prev) => prev.map((n) => (ids.includes(n.id) ? { ...n, read } : n)));

  function writeReadFlag(ids: string[], read: boolean): Promise<boolean> {
    if (!ids.length) return Promise.resolve(true);
    setReadFlag(ids, read);
    return mutate(
      "Failed to update notifications",
      () =>
        enqueue("notifications", () =>
          affected(db().from("notifications").update({ is_read: read }).in("id", ids).select("id")),
        ),
      () => setReadFlag(ids, !read),
    );
  }

  function markRead(id: string) {
    const item = env.notifications.ref.current.find((n) => n.id === id);
    return writeReadFlag(item && !item.read ? [id] : [], true);
  }

  function toggleRead(id: string) {
    const item = env.notifications.ref.current.find((n) => n.id === id);
    return item ? writeReadFlag([id], !item.read) : Promise.resolve(false);
  }

  function markAllRead() {
    return writeReadFlag(
      env.notifications.ref.current.filter((n) => !n.read).map((n) => n.id),
      true,
    );
  }

  function updateNotificationPreferences(
    patch: Partial<NotificationPreferences>,
  ): Promise<boolean> {
    const previous = env.preferences.ref.current;
    const keys = Object.keys(patch) as (keyof NotificationPreferences)[];
    env.preferences.set({ ...previous, ...patch });
    return mutate(
      "Failed to save preferences",
      () =>
        enqueue("preferences", () =>
          run(
            db()
              .from("notification_preferences")
              .upsert({
                user_id: env.userId.current,
                ...Object.fromEntries(keys.map((key) => [preferenceColumns[key], patch[key]])),
                updated_at: new Date().toISOString(),
              }),
          ),
        ),
      () =>
        env.preferences.set((current) => ({
          ...current,
          ...Object.fromEntries(keys.map((key) => [key, previous[key]])),
        })),
    );
  }

  // ---- reality records -----------------------------------------------------

  async function insertRecord<R>(
    title: string,
    table: "commitments" | "assumptions" | "decisions",
    record: Record<string, unknown>,
    onSaved: (row: R) => void,
  ): Promise<boolean> {
    if (!canWrite()) return false;
    const workspaceId = env.workspaceId.ref.current;
    return mutate(title, async () => {
      const row = await run<R>(
        db()
          .from(table)
          .insert({ ...record, workspace_id: workspaceId })
          .select()
          .single(),
      );
      if (stillIn(workspaceId)) onSaved(row);
    });
  }

  const addCommitment = (input: Omit<Commitment, "id" | "createdAt">) =>
    insertRecord<Parameters<typeof commitmentFromRow>[0]>(
      "Failed to save commitment",
      "commitments",
      {
        project_id: input.projectId,
        title: input.title,
        owner_id: input.ownerId,
        due_date: input.dueDate || null,
        status: input.status,
        confidence: input.confidence,
        evidence: input.evidence,
      },
      (row) => env.commitments.set((prev) => [commitmentFromRow(row), ...prev]),
    );

  const addAssumption = (input: Omit<Assumption, "id" | "createdAt">) =>
    insertRecord<Parameters<typeof assumptionFromRow>[0]>(
      "Failed to save assumption",
      "assumptions",
      {
        project_id: input.projectId,
        statement: input.statement,
        owner_id: input.ownerId,
        review_date: input.reviewDate || null,
        status: input.status,
        impact: input.impact,
      },
      (row) => env.assumptions.set((prev) => [assumptionFromRow(row), ...prev]),
    );

  const addDecision = (input: Omit<Decision, "id" | "decidedAt">) =>
    insertRecord<Parameters<typeof decisionFromRow>[0]>(
      "Failed to save decision",
      "decisions",
      {
        project_id: input.projectId,
        title: input.title,
        rationale: input.rationale,
        owner_id: input.ownerId,
        review_date: input.reviewDate || null,
      },
      (row) => env.decisions.set((prev) => [decisionFromRow(row), ...prev]),
    );

  function updateCommitment(id: string, patch: CommitmentPatch): Promise<boolean> {
    const previous = env.commitments.ref.current.find((c) => c.id === id);
    if (!previous || !canWrite()) return Promise.resolve(false);
    const next = { ...patch };
    if (next.confidence !== undefined) {
      next.confidence = Math.min(100, Math.max(0, Math.round(next.confidence)));
    }
    const edit = (change: CommitmentPatch) =>
      env.commitments.set((prev) => prev.map((c) => (c.id === id ? { ...c, ...change } : c)));
    edit(next);
    return mutate(
      "Failed to update commitment",
      () =>
        enqueue(`commitment:${id}`, () =>
          affected(db().from("commitments").update(next).eq("id", id).select("id")),
        ),
      () =>
        edit(
          Object.fromEntries(
            (Object.keys(next) as (keyof CommitmentPatch)[]).map((k) => [k, previous[k]]),
          ),
        ),
    );
  }

  function updateAssumption(id: string, patch: Pick<Assumption, "status">): Promise<boolean> {
    const previous = env.assumptions.ref.current.find((a) => a.id === id);
    if (!previous || !canWrite()) return Promise.resolve(false);
    const edit = (status: Assumption["status"]) =>
      env.assumptions.set((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
    edit(patch.status);
    return mutate(
      "Failed to update assumption",
      () =>
        enqueue(`assumption:${id}`, () =>
          affected(
            db().from("assumptions").update({ status: patch.status }).eq("id", id).select("id"),
          ),
        ),
      () => edit(previous.status),
    );
  }

  return {
    setWorkspaceId,
    inviteMember,
    revokeInvitation,
    acceptInvitation,
    changeRole,
    removeMember,
    updateProfile,
    createProject,
    updateProject,
    deleteProject,
    addMilestone,
    toggleMilestone,
    removeMilestone,
    createTask,
    updateTask,
    deleteTask,
    duplicateTask,
    bulkUpdate,
    bulkDelete,
    addComment,
    deleteComment,
    toggleSubtask,
    addSubtask,
    removeSubtask,
    uploadFile,
    getFileUrl,
    removeFile,
    markRead,
    toggleRead,
    markAllRead,
    updateNotificationPreferences,
    addCommitment,
    addAssumption,
    addDecision,
    updateCommitment,
    updateAssumption,
  };
}

/** The server sends one per sign-in; this only avoids asking again on every reload. */
function sendLoginEmailOnce(session: Session) {
  const signIn = `${session.user.id}:${session.user.last_sign_in_at ?? ""}`;
  try {
    if (window.localStorage.getItem("taskflow.login-email") === signIn) return;
    window.localStorage.setItem("taskflow.login-email", signIn);
  } catch {
    return;
  }
  void sendLoginEmailFn({ data: { accessToken: session.access_token } }).catch(() => {});
}

function sendWelcomeOnce(session: Session) {
  try {
    if (window.sessionStorage.getItem(WELCOME_KEY) === session.user.id) return;
    window.sessionStorage.setItem(WELCOME_KEY, session.user.id);
  } catch {
    return;
  }
  void sendWelcomeEmailFn({ data: { accessToken: session.access_token } }).catch(() => {});
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<{ status: AuthStatus; userId: string; email: string }>({
    status: "loading",
    userId: "",
    email: "",
  });
  const userIdRef = useRef("");
  const [workspaceId, setActiveWorkspace, workspaceIdRef] = useRefState("");
  const [workspaces, setWorkspaces, workspacesRef] = useRefState<Workspace[]>([]);
  const [users, setUsers, usersRef] = useRefState<User[]>([]);
  const [invitations, setInvitations, invitationsRef] = useRefState<WorkspaceInvitation[]>([]);
  const [rawProjects, setProjects, projectsRef] = useRefState<Project[]>([]);
  const [rawTasks, setTasks, tasksRef] = useRefState<Task[]>([]);
  const [files, setFiles, filesRef] = useRefState<TaskFile[]>([]);
  const [activities, setActivities, activitiesRef] = useRefState<Activity[]>([]);
  const [notifications, setNotifications, notificationsRef] = useRefState<AppNotification[]>([]);
  const [notificationPreferences, setPreferences, preferencesRef] =
    useRefState<NotificationPreferences>(defaultNotificationPreferences);
  const [commitments, setCommitments, commitmentsRef] = useRefState<Commitment[]>([]);
  const [assumptions, setAssumptions, assumptionsRef] = useRefState<Assumption[]>([]);
  const [decisions, setDecisions, decisionsRef] = useRefState<Decision[]>([]);
  const confirmedRef = useRef(new Map<string, Task>());

  const [reloadCount, setReloadCount] = useState(0);
  const [loadedKey, setLoadedKey] = useState("");
  const [loadError, setLoadError] = useState<string | null>(null);
  const [theme, setThemeState] = useState<Theme>("system");
  const [sync, setSync] = useState<SyncState>("idle");
  const [offline, setOffline] = useState(false);
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [newTaskOpen, setNewTaskOpenState] = useState(false);
  const [newTaskDefaults, setNewTaskDefaults] = useState<Partial<NewTaskInput>>({});
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);

  const clearWorkspaceData = useCallback(() => {
    setUsers([]);
    setInvitations([]);
    setProjects([]);
    setTasks([]);
    setFiles([]);
    setActivities([]);
    setCommitments([]);
    setAssumptions([]);
    setDecisions([]);
    confirmedRef.current.clear();
    setOpenTaskId(null);
    setNewTaskOpenState(false);
  }, [
    setUsers,
    setInvitations,
    setProjects,
    setTasks,
    setFiles,
    setActivities,
    setCommitments,
    setAssumptions,
    setDecisions,
  ]);

  /** Refetches. Pass a workspace id to switch to it ("" for the default one). */
  const reload = useCallback(
    (preferredWorkspaceId?: string) => {
      if (preferredWorkspaceId !== undefined) {
        window.localStorage.setItem(WORKSPACE_KEY, preferredWorkspaceId);
        if (preferredWorkspaceId !== workspaceIdRef.current) {
          clearWorkspaceData();
          setActiveWorkspace(preferredWorkspaceId);
        }
      }
      setReloadCount((n) => n + 1);
    },
    [clearWorkspaceData, setActiveWorkspace, workspaceIdRef],
  );
  const retry = useCallback(() => reload(), [reload]);

  const [actions] = useState(() =>
    createActions({
      userId: userIdRef,
      workspaceId: { set: setActiveWorkspace, ref: workspaceIdRef },
      workspaces: { set: setWorkspaces, ref: workspacesRef },
      users: { set: setUsers, ref: usersRef },
      invitations: { set: setInvitations, ref: invitationsRef },
      projects: { set: setProjects, ref: projectsRef },
      tasks: { set: setTasks, ref: tasksRef },
      files: { set: setFiles, ref: filesRef },
      activities: { set: setActivities, ref: activitiesRef },
      notifications: { set: setNotifications, ref: notificationsRef },
      preferences: { set: setPreferences, ref: preferencesRef },
      commitments: { set: setCommitments, ref: commitmentsRef },
      assumptions: { set: setAssumptions, ref: assumptionsRef },
      decisions: { set: setDecisions, ref: decisionsRef },
      confirmed: confirmedRef,
      setSync,
      closeTask: (id) => setOpenTaskId((current) => (current === id ? null : current)),
      reload,
    }),
  );

  /** Opens a task, switching workspace first if it lives in another one. */
  const pendingTaskRef = useRef<string | null>(null);
  const openTask = useCallback(
    (id: string | null) => {
      const client = supabase;
      if (!client || id === null || tasksRef.current.some((t) => t.id === id)) {
        setOpenTaskId(id);
        return;
      }
      void client
        .from("tasks")
        .select("workspace_id")
        .eq("id", id)
        .maybeSingle()
        .then(({ data }) => {
          const target = data?.["workspace_id"] as string | undefined;
          if (target && target !== workspaceIdRef.current) {
            pendingTaskRef.current = id;
            reload(target);
          } else {
            setOpenTaskId(id);
          }
        });
    },
    [reload, tasksRef, workspaceIdRef],
  );

  // Theme
  useEffect(() => {
    const stored = window.localStorage.getItem(THEME_KEY) as Theme | null;
    if (stored) setThemeState(stored);
  }, []);
  const setTheme = useCallback((next: Theme) => {
    window.localStorage.setItem(THEME_KEY, next);
    setThemeState(next);
  }, []);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const current = (window.localStorage.getItem(THEME_KEY) as Theme | null) ?? theme;
      document.documentElement.classList.toggle(
        "dark",
        current === "dark" || (current === "system" && media.matches),
      );
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);

  // Session. The callback only records state: calling Supabase inside it can deadlock.
  useEffect(() => {
    if (!supabase) {
      setAuth({ status: "signed_out", userId: "", email: "" });
      return;
    }
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      const next = {
        status: session ? ("signed_in" as const) : ("signed_out" as const),
        userId: session?.user.id ?? "",
        email: session?.user.email ?? "",
      };
      userIdRef.current = next.userId;
      // Repeated SIGNED_IN and TOKEN_REFRESHED for the same user change nothing.
      setAuth((prev) =>
        prev.status === next.status && prev.userId === next.userId && prev.email === next.email
          ? prev
          : next,
      );
      if (event === "SIGNED_IN" && session) {
        window.setTimeout(() => {
          sendWelcomeOnce(session);
          sendLoginEmailOnce(session);
        }, 0);
      } else if (event === "SIGNED_OUT") {
        window.sessionStorage.removeItem(WELCOME_KEY);
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Workspace data
  const loadKey = auth.userId ? `${auth.userId}:${reloadCount}` : "";
  const dataOwnerRef = useRef("");
  const emailRef = useRef("");
  emailRef.current = auth.email;

  useEffect(() => {
    const userId = loadKey.split(":")[0] ?? "";
    if (dataOwnerRef.current !== userId) {
      dataOwnerRef.current = userId;
      clearWorkspaceData();
      setWorkspaces([]);
      setActiveWorkspace("");
    }
    setLoadError(null);
    if (!userId) {
      setLoadedKey("");
      return;
    }
    let active = true;
    loadWorkspaceData(
      { id: userId, email: emailRef.current },
      window.localStorage.getItem(WORKSPACE_KEY),
    )
      .then((data) => {
        if (!active) return;
        window.localStorage.setItem(WORKSPACE_KEY, data.workspaceId);
        confirmedRef.current = new Map(data.tasks.map((t) => [t.id, t]));
        setWorkspaces(data.workspaces);
        setActiveWorkspace(data.workspaceId);
        setUsers(data.users);
        setInvitations(data.invitations);
        setProjects(data.projects);
        setTasks(data.tasks);
        setFiles(data.files);
        setActivities(data.activities);
        setCommitments(data.commitments);
        setAssumptions(data.assumptions);
        setDecisions(data.decisions);
        if (pendingTaskRef.current) {
          setOpenTaskId(pendingTaskRef.current);
          pendingTaskRef.current = null;
        }
        setLoadedKey(loadKey);
        if (data.partial) toast.warning("Some workspace data couldn't be loaded.");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setLoadError(describeError(error));
        setLoadedKey(loadKey);
      });
    return () => {
      active = false;
    };
  }, [
    loadKey,
    clearWorkspaceData,
    setWorkspaces,
    setActiveWorkspace,
    setUsers,
    setInvitations,
    setProjects,
    setTasks,
    setFiles,
    setActivities,
    setCommitments,
    setAssumptions,
    setDecisions,
  ]);

  // Notifications belong to the user rather than to a workspace.
  useEffect(() => {
    const client = supabase;
    const userId = auth.userId;
    setNotifications([]);
    setPreferences(defaultNotificationPreferences);
    if (!client || !userId) return;
    let active = true;
    void loadNotifications(userId)
      .then((data) => {
        if (!active) return;
        setNotifications(data.notifications);
        if (data.preferences) setPreferences(data.preferences);
      })
      .catch(() => {});

    const filter = { schema: "public", table: "notifications", filter: `user_id=eq.${userId}` };
    const channel = client
      .channel(`notifications:${userId}:${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "INSERT", ...filter }, (payload) => {
        const incoming = notificationFromRow(payload.new as NotificationRow);
        setNotifications((prev) =>
          prev.some((n) => n.id === incoming.id) ? prev : [incoming, ...prev],
        );
        toast(incoming.title, { description: incoming.body });
      })
      .on("postgres_changes", { event: "UPDATE", ...filter }, (payload) => {
        const updated = notificationFromRow(payload.new as NotificationRow);
        setNotifications((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      })
      .subscribe();

    return () => {
      active = false;
      void client.removeChannel(channel);
    };
  }, [auth.userId, setNotifications, setPreferences]);

  // Connectivity
  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  useEffect(() => {
    if (!offline && loadError) retry();
    // Only react to connectivity changes, not to each new load error.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offline]);

  const setNewTaskOpen = useCallback((v: boolean, defaults?: Partial<NewTaskInput>) => {
    setNewTaskDefaults(defaults ?? {});
    setNewTaskOpenState(v);
  }, []);

  const tasks = useMemo(() => {
    const keys = new Map(rawProjects.map((p) => [p.id, p.key]));
    return rawTasks.map((task) => ({
      ...task,
      key: taskKey(keys.get(task.projectId), task.number, task.id),
      attachmentIds: files.filter((f) => f.taskId === task.id).map((f) => f.id),
    }));
  }, [rawTasks, rawProjects, files]);

  const projects = useMemo(
    () =>
      rawProjects.map((project) => ({
        ...project,
        memberIds: [
          ...new Set(
            [
              project.ownerId,
              ...rawTasks.filter((t) => t.projectId === project.id).map((t) => t.assigneeId),
            ].filter((id): id is string => Boolean(id)),
          ),
        ],
      })),
    [rawProjects, rawTasks],
  );

  const labels = useMemo(
    () => [...new Set(rawTasks.flatMap((t) => t.labels))].sort((a, b) => a.localeCompare(b)),
    [rawTasks],
  );

  const currentUser = useMemo<User>(
    () =>
      users.find((u) => u.id === auth.userId) ?? {
        id: auth.userId,
        name: "",
        email: auth.email,
        initials: "",
        role: "Viewer",
        title: "",
        presence: "offline",
        timezone: "UTC",
        color: "bg-muted text-muted-foreground",
      },
    [users, auth.userId, auth.email],
  );
  const loaded = users.some((u) => u.id === auth.userId);

  const value: AppState = {
    ...actions,
    authStatus: auth.status,
    users,
    currentUser,
    canEdit: loaded && currentUser.role !== "Viewer",
    isAdmin: loaded && (currentUser.role === "Owner" || currentUser.role === "Admin"),
    workspaces,
    workspaceId,
    invitations,
    projects,
    tasks,
    labels,
    files,
    activities,
    notifications,
    notificationPreferences,
    commitments,
    assumptions,
    decisions,
    theme,
    setTheme,
    sync,
    isHydrating: Boolean(loadKey) && loadedKey !== loadKey,
    loadError,
    retry,
    offline,
    openTaskId,
    openTask,
    newTaskOpen,
    setNewTaskOpen,
    newTaskDefaults,
    paletteOpen,
    setPaletteOpen,
    aiOpen,
    setAiOpen,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

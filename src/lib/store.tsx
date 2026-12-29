import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import type {
  Activity,
  Assumption,
  AppNotification,
  Comment,
  Commitment,
  Decision,
  Milestone,
  NotificationPreferences,
  Project,
  SavedView,
  Subtask,
  Task,
  TaskFile,
  TaskPriority,
  TaskStatus,
  User,
  Workspace,
} from "@/data/types";
import { apiRequest, getAccessToken, hasApiSession } from "@/lib/api";
import {
  sendProjectInviteEmailFn,
  sendTaskNotificationEmailFn,
  sendWelcomeEmailFn,
} from "@/lib/email-actions";
import { supabase } from "@/lib/supabase";

export type Theme = "light" | "dark" | "system";
export type SyncState = "idle" | "saving" | "saved" | "syncing";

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

interface AppState {
  users: User[];
  currentUser: User;
  workspaces: Workspace[];
  workspaceId: string;
  setWorkspaceId: (id: string) => void;
  projects: Project[];
  tasks: Task[];
  files: TaskFile[];
  activities: Activity[];
  notifications: AppNotification[];
  notificationPreferences: NotificationPreferences;
  updateNotificationPreferences: (patch: Partial<NotificationPreferences>) => void;
  savedViews: SavedView[];
  commitments: Commitment[];
  assumptions: Assumption[];
  decisions: Decision[];
  addCommitment: (input: Omit<Commitment, "id">) => void;
  addAssumption: (input: Omit<Assumption, "id">) => void;
  addDecision: (input: Omit<Decision, "id">) => void;
  templates: [];
  labels: string[];
  theme: Theme;
  setTheme: (t: Theme) => void;
  sync: SyncState;
  isHydrating: boolean;
  offline: boolean;
  setOffline: (v: boolean) => void;
  // task actions
  createTask: (input: NewTaskInput) => Task;
  updateTask: (id: string, patch: Partial<Task>) => void;
  deleteTask: (id: string) => void;
  duplicateTask: (id: string) => void;
  bulkUpdate: (ids: string[], patch: Partial<Task>) => void;
  bulkDelete: (ids: string[]) => void;
  addComment: (taskId: string, body: string) => void;
  deleteComment: (taskId: string, commentId: string) => void;
  toggleSubtask: (taskId: string, subtaskId: string) => void;
  addSubtask: (taskId: string, title: string) => void;
  removeSubtask: (taskId: string, subtaskId: string) => void;
  // project actions
  updateProject: (id: string, patch: Partial<Project>) => void;
  deleteProject: (id: string) => void;
  // notifications
  markRead: (id: string) => void;
  toggleRead: (id: string) => void;
  markAllRead: () => void;
  // views
  addView: (name: string, filters: SavedView["filters"]) => void;
  renameView: (id: string, name: string) => void;
  removeView: (id: string) => void;
  // team
  addMember: (name: string, email: string, role: User["role"], title?: string) => User;
  removeMember: (id: string) => void;
  changeRole: (id: string, role: User["role"]) => void;
  // ui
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

const AppContext = createContext<AppState | null>(null);

let idCounter = 1000;
const nextId = (prefix: string) =>
  typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${prefix}-${++idCounter}`;

type ApiProject = {
  id: string;
  key: string;
  name: string;
  description: string;
  status: Project["status"];
  health: Project["health"];
  owner_id?: string | null;
  start_date?: string | null;
  due_date?: string | null;
};
type ApiTask = {
  id: string;
  project_id: string;
  title: string;
  description: string;
  status: Task["status"];
  priority: Task["priority"];
  assignee_id: string | null;
  start_date?: string | null;
  due_date: string | null;
  estimate_hours?: number | string | null;
  labels?: string[] | null;
  recurrence?: Task["recurrence"] | null;
  created_by: string;
  created_at: string;
  updated_at: string;
};
type ApiComment = {
  id: string;
  task_id: string;
  author_id: string;
  body: string;
  created_at: string;
};
type ApiSubtask = {
  id: string;
  task_id: string;
  title: string;
  done: boolean;
  position?: number;
};
type ApiMilestone = {
  id: string;
  project_id: string;
  title: string;
  due_date: string | null;
  done: boolean;
};
type ApiActivity = {
  id: string;
  actor_id: string | null;
  action: string;
  target: string;
  project_id: string | null;
  task_id: string | null;
  created_at: string;
};
type ApiSavedView = {
  id: string;
  name: string;
  filters: SavedView["filters"] | null;
};
type ApiUser = { id: string; email: string; name: string };
type ApiWorkspace = { id: string; name: string; plan: string };
type ApiCommitment = {
  id: string;
  project_id: string | null;
  title: string;
  owner_id: string | null;
  due_date: string | null;
  status: Commitment["status"];
  confidence: number;
  evidence: string;
  created_at?: string;
};
type ApiAssumption = {
  id: string;
  project_id: string | null;
  statement: string;
  owner_id: string | null;
  review_date: string | null;
  status: Assumption["status"];
  impact: Assumption["impact"];
  created_at?: string;
};
type ApiDecision = {
  id: string;
  project_id: string | null;
  title: string;
  rationale: string;
  owner_id: string | null;
  review_date: string | null;
  decided_at?: string;
};

const fromApiCommitment = (item: ApiCommitment): Commitment => ({
  id: item.id,
  projectId: item.project_id,
  title: item.title,
  ownerId: item.owner_id,
  dueDate: item.due_date,
  status: item.status,
  confidence: item.confidence,
  evidence: item.evidence,
  ...(item.created_at !== undefined ? { createdAt: item.created_at } : {}),
});
const fromApiAssumption = (item: ApiAssumption): Assumption => ({
  id: item.id,
  projectId: item.project_id,
  statement: item.statement,
  ownerId: item.owner_id,
  reviewDate: item.review_date,
  status: item.status,
  impact: item.impact,
  ...(item.created_at !== undefined ? { createdAt: item.created_at } : {}),
});
const fromApiDecision = (item: ApiDecision): Decision => ({
  id: item.id,
  projectId: item.project_id,
  title: item.title,
  rationale: item.rationale,
  ownerId: item.owner_id,
  reviewDate: item.review_date,
  ...(item.decided_at !== undefined ? { decidedAt: item.decided_at } : {}),
});

const fromApiProject = (project: ApiProject): Project => ({
  id: project.id,
  key: project.key,
  name: project.name,
  description: project.description,
  status: project.status,
  health: project.health,
  ownerId: project.owner_id ?? "",
  memberIds: [],
  startDate: project.start_date ?? "",
  dueDate: project.due_date ?? "",
  milestones: [],
});

const defaultNotificationPreferences: NotificationPreferences = {
  taskAssignmentEmails: true,
  projectInvitationEmails: true,
  deadlineReminderEmails: true,
  taskUpdateEmails: false,
  inAppNotifications: true,
};

type ApiNotification = {
  id: string;
  type: AppNotification["type"];
  actor_id: string | null;
  title: string;
  message: string;
  created_at: string;
  is_read: boolean;
  task_id: string | null;
  project_id: string | null;
};

const fromApiNotification = (n: ApiNotification): AppNotification => ({
  id: n.id,
  type: n.type,
  actorId: n.actor_id,
  title: n.title,
  body: n.message,
  createdAt: n.created_at,
  read: n.is_read,
  ...(n.task_id ? { taskId: n.task_id } : {}),
  ...(n.project_id ? { projectId: n.project_id } : {}),
});

const fromApiTask = (task: ApiTask): Task => ({
  id: task.id,
  key: task.id.slice(0, 8).toUpperCase(),
  title: task.title,
  description: task.description,
  projectId: task.project_id,
  status: task.status,
  priority: task.priority,
  assigneeId: task.assignee_id,
  createdById: task.created_by,
  startDate: task.start_date ?? null,
  dueDate: task.due_date,
  estimateHours: Number(task.estimate_hours ?? 0),
  labels: Array.isArray(task.labels) ? task.labels : [],
  subtasks: [],
  comments: [],
  blockedBy: [],
  blocks: [],
  relatedTo: [],
  recurrence: task.recurrence ?? "none",
  parentTaskId: null,
  attachmentIds: [],
  createdAt: task.created_at,
  updatedAt: task.updated_at,
});

const fromApiUser = (user: ApiUser): User => ({
  id: user.id,
  name: user.name,
  email: user.email,
  initials: user.name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase(),
  role: "Owner",
  title: "Workspace owner",
  presence: "online",
  timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
  color: "bg-brand text-brand-foreground",
});

export function AppProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [files] = useState<TaskFile[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notificationPreferences, setNotificationPreferences] = useState<NotificationPreferences>(
    defaultNotificationPreferences,
  );
  const [savedViews, setSavedViews] = useState<SavedView[]>([]);
  const [commitments, setCommitments] = useState<Commitment[]>([]);
  const [assumptions, setAssumptions] = useState<Assumption[]>([]);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [teamUsers, setTeamUsers] = useState<User[]>([]);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [theme, setThemeState] = useState<Theme>("system");
  const [sync, setSync] = useState<SyncState>("idle");
  const [isHydrating, setIsHydrating] = useState(false);
  const [offline, setOffline] = useState(false);
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [newTaskOpen, setNewTaskOpenState] = useState(false);
  const [newTaskDefaults, setNewTaskDefaults] = useState<Partial<NewTaskInput>>({});
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [aiOpen, setAiOpenState] = useState(false);

  // Keep refs to projects and tasks so callbacks don't go stale
  const projectsRef = useRef(projects);
  useEffect(() => {
    projectsRef.current = projects;
  }, [projects]);

  const tasksRef = useRef(tasks);
  useEffect(() => {
    tasksRef.current = tasks;
  }, [tasks]);

  useEffect(() => {
    const stored = window.localStorage.getItem("tfp-theme") as Theme | null;
    if (stored) setThemeState(stored);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const dark =
        theme === "dark" ||
        (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
      root.classList.toggle("dark", dark);
    };
    apply();
    window.localStorage.setItem("tfp-theme", theme);
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);

  useEffect(() => {
    let active = true;
    let realtimeChannel: ReturnType<NonNullable<typeof supabase>["channel"]> | null = null;

    const cleanupRealtime = () => {
      if (realtimeChannel && supabase) {
        void supabase.removeChannel(realtimeChannel);
        realtimeChannel = null;
      }
    };

    const clearWorkspace = () => {
      if (!active) return;
      cleanupRealtime();
      setWorkspaceId("");
      setWorkspaces([]);
      setTeamUsers([]);
      setProjects([]);
      setTasks([]);
      setNotifications([]);
      setNotificationPreferences(defaultNotificationPreferences);
      setCommitments([]);
      setAssumptions([]);
      setDecisions([]);
      setActivities([]);
      setSavedViews([]);
      setIsHydrating(false);
      setOffline(false);
    };

    const hydrateOptionalTables = async (wsId: string, taskIds: string[], projectIds: string[]) => {
      if (!supabase) return;
      const client = supabase;
      const [commentsRes, subtasksRes, milestonesRes, activitiesRes, viewsRes] =
        await Promise.allSettled([
          taskIds.length
            ? client
                .from("task_comments")
                .select("id, task_id, author_id, body, created_at")
                .in("task_id", taskIds)
                .order("created_at", { ascending: true })
            : Promise.resolve({ data: [], error: null }),
          taskIds.length
            ? client
                .from("task_subtasks")
                .select("id, task_id, title, done, position")
                .in("task_id", taskIds)
                .order("position", { ascending: true })
            : Promise.resolve({ data: [], error: null }),
          projectIds.length
            ? client
                .from("project_milestones")
                .select("id, project_id, title, due_date, done")
                .in("project_id", projectIds)
                .order("position", { ascending: true })
            : Promise.resolve({ data: [], error: null }),
          client
            .from("activities")
            .select("id, actor_id, action, target, project_id, task_id, created_at")
            .eq("workspace_id", wsId)
            .order("created_at", { ascending: false })
            .limit(100),
          client
            .from("saved_views")
            .select("id, name, filters")
            .eq("workspace_id", wsId)
            .order("created_at", { ascending: false }),
        ]);

      if (!active) return;

      if (
        commentsRes.status === "fulfilled" &&
        !commentsRes.value.error &&
        Array.isArray(commentsRes.value.data)
      ) {
        const byTask = new Map<string, Comment[]>();
        for (const row of commentsRes.value.data as ApiComment[]) {
          const list = byTask.get(row.task_id) ?? [];
          list.push({
            id: row.id,
            authorId: row.author_id,
            body: row.body,
            createdAt: row.created_at,
          });
          byTask.set(row.task_id, list);
        }
        setTasks((prev) =>
          prev.map((t) => {
            const comments = byTask.get(t.id);
            return comments ? { ...t, comments } : t;
          }),
        );
      }

      if (
        subtasksRes.status === "fulfilled" &&
        !subtasksRes.value.error &&
        Array.isArray(subtasksRes.value.data)
      ) {
        const byTask = new Map<string, Subtask[]>();
        for (const row of subtasksRes.value.data as ApiSubtask[]) {
          const list = byTask.get(row.task_id) ?? [];
          list.push({ id: row.id, title: row.title, done: Boolean(row.done) });
          byTask.set(row.task_id, list);
        }
        setTasks((prev) =>
          prev.map((t) => {
            const subtasks = byTask.get(t.id);
            return subtasks ? { ...t, subtasks } : t;
          }),
        );
      }

      if (
        milestonesRes.status === "fulfilled" &&
        !milestonesRes.value.error &&
        Array.isArray(milestonesRes.value.data)
      ) {
        const byProject = new Map<string, Milestone[]>();
        for (const row of milestonesRes.value.data as ApiMilestone[]) {
          const list = byProject.get(row.project_id) ?? [];
          list.push({
            id: row.id,
            title: row.title,
            date: row.due_date ?? "",
            done: Boolean(row.done),
          });
          byProject.set(row.project_id, list);
        }
        setProjects((prev) =>
          prev.map((p) => {
            const milestones = byProject.get(p.id);
            return milestones ? { ...p, milestones } : p;
          }),
        );
      }

      if (
        activitiesRes.status === "fulfilled" &&
        !activitiesRes.value.error &&
        Array.isArray(activitiesRes.value.data)
      ) {
        setActivities(
          (activitiesRes.value.data as ApiActivity[]).map((row) => ({
            id: row.id,
            actorId: row.actor_id ?? "",
            action: row.action,
            target: row.target,
            projectId: row.project_id,
            taskId: row.task_id,
            createdAt: row.created_at,
          })),
        );
      }

      if (
        viewsRes.status === "fulfilled" &&
        !viewsRes.value.error &&
        Array.isArray(viewsRes.value.data)
      ) {
        setSavedViews(
          (viewsRes.value.data as ApiSavedView[]).map((row) => ({
            id: row.id,
            name: row.name,
            filters: row.filters ?? {},
          })),
        );
      }
    };

    const loadNotificationsAndPrefs = async (userId: string) => {
      if (!supabase) return;
      const [notifRes, prefRes] = await Promise.all([
        supabase
          .from("notifications")
          .select("id, type, actor_id, title, message, created_at, is_read, task_id, project_id")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .limit(50),
        supabase
          .from("notification_preferences")
          .select(
            "task_assignment_emails, project_invitation_emails, deadline_reminder_emails, task_update_emails, in_app_notifications",
          )
          .eq("user_id", userId)
          .maybeSingle(),
      ]);
      if (!active) return;
      if (!notifRes.error && notifRes.data) {
        setNotifications((notifRes.data as ApiNotification[]).map(fromApiNotification));
      }
      if (!prefRes.error && prefRes.data) {
        setNotificationPreferences({
          taskAssignmentEmails: Boolean(prefRes.data.task_assignment_emails),
          projectInvitationEmails: Boolean(prefRes.data.project_invitation_emails),
          deadlineReminderEmails: Boolean(prefRes.data.deadline_reminder_emails),
          taskUpdateEmails: Boolean(prefRes.data.task_update_emails),
          inAppNotifications: Boolean(prefRes.data.in_app_notifications),
        });
      }

      cleanupRealtime();
      realtimeChannel = supabase
        .channel(`notifications:${userId}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${userId}`,
          },
          (payload) => {
            if (!active) return;
            const incoming = fromApiNotification(payload.new as ApiNotification);
            setNotifications((prev) =>
              prev.some((n) => n.id === incoming.id) ? prev : [incoming, ...prev],
            );
            toast(incoming.title, { description: incoming.body });
          },
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${userId}`,
          },
          (payload) => {
            if (!active) return;
            const updated = fromApiNotification(payload.new as ApiNotification);
            setNotifications((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
          },
        )
        .subscribe();
    };

    const loadWorkspace = () => {
      if (!hasApiSession()) {
        setIsHydrating(false);
        return;
      }
      setIsHydrating(true);
      void apiRequest<{
        workspaceId: string;
        workspace: ApiWorkspace;
        user: ApiUser;
        projects: ApiProject[];
        tasks: ApiTask[];
        commitments: ApiCommitment[];
        assumptions: ApiAssumption[];
        decisions: ApiDecision[];
      }>("/api/bootstrap")
        .then((data) => {
          if (!active) return;
          const mappedProjects = data.projects.map(fromApiProject);
          const mappedTasks = data.tasks.map(fromApiTask);
          setWorkspaceId(data.workspaceId);
          setWorkspaces([
            { ...data.workspace, initials: data.workspace.name.slice(0, 2).toUpperCase() },
          ]);
          setTeamUsers([fromApiUser(data.user)]);
          setProjects(mappedProjects);
          setTasks(mappedTasks);
          setCommitments(data.commitments.map(fromApiCommitment));
          setAssumptions(data.assumptions.map(fromApiAssumption));
          setDecisions(data.decisions.map(fromApiDecision));
          setOffline(false);
          void loadNotificationsAndPrefs(data.user.id);
          void hydrateOptionalTables(
            data.workspaceId,
            mappedTasks.map((t) => t.id),
            mappedProjects.map((p) => p.id),
          );
        })
        .catch(() => active && setOffline(true))
        .finally(() => {
          if (active) setIsHydrating(false);
        });
    };

    loadWorkspace();
    const subscription = supabase?.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        loadWorkspace();
        if (event === "SIGNED_IN" && session?.access_token) {
          void sendWelcomeEmailFn({
            data: {
              accessToken: session.access_token,
              appUrl: window.location.origin,
            },
          }).catch(() => {});
        }
      } else if (event === "SIGNED_OUT") {
        clearWorkspace();
      }
    }).data.subscription;

    return () => {
      active = false;
      cleanupRealtime();
      subscription?.unsubscribe();
    };
  }, []);

  const touch = useCallback(() => {
    setSync("saving");
    window.setTimeout(() => setSync("saved"), 500);
    window.setTimeout(() => setSync("idle"), 2600);
  }, []);

  const addCommitment = useCallback(
    (input: Omit<Commitment, "id">) => {
      const item: Commitment = { ...input, id: nextId("commit") };
      setCommitments((prev) => [item, ...prev]);
      void apiRequest("/api/commitments", { method: "POST", body: JSON.stringify(item) }).catch(
        () => setOffline(true),
      );
      touch();
    },
    [touch],
  );
  const addAssumption = useCallback(
    (input: Omit<Assumption, "id">) => {
      const item: Assumption = { ...input, id: nextId("assumption") };
      setAssumptions((prev) => [item, ...prev]);
      void apiRequest("/api/assumptions", { method: "POST", body: JSON.stringify(item) }).catch(
        () => setOffline(true),
      );
      touch();
    },
    [touch],
  );
  const addDecision = useCallback(
    (input: Omit<Decision, "id">) => {
      const item: Decision = { ...input, id: nextId("decision") };
      setDecisions((prev) => [item, ...prev]);
      void apiRequest("/api/decisions", { method: "POST", body: JSON.stringify(item) }).catch(() =>
        setOffline(true),
      );
      touch();
    },
    [touch],
  );

  const logActivity = useCallback(
    (action: string, target: string, projectId: string | null, taskId: string | null) => {
      const id = nextId("a");
      const actorId = teamUsers[0]?.id ?? "";
      const createdAt = new Date().toISOString();
      setActivities((prev) => [
        {
          id,
          actorId,
          action,
          target,
          projectId,
          taskId,
          createdAt,
        },
        ...prev,
      ]);
      if (supabase && workspaceId) {
        void supabase
          .from("activities")
          .insert({
            id,
            workspace_id: workspaceId,
            actor_id: actorId || null,
            action,
            target,
            project_id: projectId,
            task_id: taskId,
          })
          .then(({ error }) => {
            if (error) {
              // Best-effort activity logging; ignore if optional table is missing.
            }
          });
      }
    },
    [teamUsers, workspaceId],
  );

  const patchTask = useCallback(
    (id: string, patch: Partial<Task>) => {
      const previous = tasksRef.current.find((t) => t.id === id);
      setTasks((prev) =>
        prev.map((t) =>
          t.id === id ? { ...t, ...patch, updatedAt: new Date().toISOString() } : t,
        ),
      );
      if (hasApiSession()) {
        const dbPatch: Record<string, unknown> = {};
        if (patch.projectId !== undefined) dbPatch["projectId"] = patch.projectId;
        if (patch.title !== undefined) dbPatch["title"] = patch.title;
        if (patch.description !== undefined) dbPatch["description"] = patch.description;
        if (patch.status !== undefined) dbPatch["status"] = patch.status;
        if (patch.priority !== undefined) dbPatch["priority"] = patch.priority;
        if (patch.assigneeId !== undefined) dbPatch["assigneeId"] = patch.assigneeId;
        if (patch.startDate !== undefined) dbPatch["startDate"] = patch.startDate;
        if (patch.dueDate !== undefined) dbPatch["dueDate"] = patch.dueDate;
        if (patch.estimateHours !== undefined) dbPatch["estimateHours"] = patch.estimateHours;
        if (patch.labels !== undefined) dbPatch["labels"] = patch.labels;
        if (patch.recurrence !== undefined) dbPatch["recurrence"] = patch.recurrence;
        if (patch.parentTaskId !== undefined) dbPatch["parentTaskId"] = patch.parentTaskId;

        if (Object.keys(dbPatch).length > 0) {
          void apiRequest(`/api/tasks/${id}`, {
            method: "PATCH",
            body: JSON.stringify(dbPatch),
          })
            .then(async () => {
              if (!previous) return;
              const nextAssignee =
                patch.assigneeId === undefined ? previous.assigneeId : patch.assigneeId;
              const nextStatus = patch.status ?? previous.status;
              const assigneeChanged =
                patch.assigneeId !== undefined && patch.assigneeId !== previous.assigneeId;
              const statusChanged = patch.status !== undefined && patch.status !== previous.status;
              if (!nextAssignee || (!assigneeChanged && !statusChanged)) return;
              const accessToken = await getAccessToken();
              if (!accessToken) return;
              const projectName = projectsRef.current.find(
                (p) => p.id === previous.projectId,
              )?.name;
              void sendTaskNotificationEmailFn({
                data: {
                  accessToken,
                  type: assigneeChanged ? "task_assigned" : "task_updated",
                  assigneeId: nextAssignee,
                  taskTitle: patch.title ?? previous.title,
                  status: nextStatus,
                  projectName,
                  appUrl: window.location.origin,
                },
              }).catch(() => {});
            })
            .catch((err: unknown) => {
              toast.error("Failed to update task", {
                description: err instanceof Error ? err.message : "Please try again.",
              });
            });
        }
      }
      touch();
    },
    [touch],
  );

  // Stable callbacks for UI open/close — defined with useCallback so references never change
  const setNewTaskOpen = useCallback((v: boolean, defaults?: Partial<NewTaskInput>) => {
    setNewTaskDefaults(defaults ?? {});
    setNewTaskOpenState(v);
  }, []);

  const setAiOpen = useCallback((v: boolean) => {
    setAiOpenState(v);
  }, []);

  const createTask = useCallback(
    (input: NewTaskInput): Task => {
      const project =
        projectsRef.current.find((p) => p.id === input.projectId) ??
        projectsRef.current[0] ??
        undefined;
      const now = new Date().toISOString();
      const task: Task = {
        id: nextId("t"),
        key: `${project?.key ?? "PRJ"}-${200 + Math.floor(Math.random() * 700)}`,
        title: input.title,
        description: input.description ?? "",
        projectId: project?.id ?? "p-1",
        status: input.status,
        priority: input.priority,
        assigneeId: input.assigneeId,
        createdById: teamUsers[0]?.id ?? "",
        startDate: input.startDate ?? null,
        dueDate: input.dueDate,
        estimateHours: input.estimateHours ?? 0,
        labels: input.labels ?? [],
        subtasks: [],
        comments: [],
        blockedBy: [],
        blocks: [],
        relatedTo: [],
        recurrence: input.recurrence ?? "none",
        parentTaskId: null,
        attachmentIds: [],
        createdAt: now,
        updatedAt: now,
      };
      setTasks((prev) => [task, ...prev]);
      if (hasApiSession()) {
        void apiRequest("/api/tasks", {
          method: "POST",
          body: JSON.stringify({
            id: task.id,
            projectId: task.projectId,
            title: task.title,
            description: task.description,
            status: task.status,
            priority: task.priority,
            assigneeId: task.assigneeId,
            startDate: task.startDate,
            dueDate: task.dueDate,
            estimateHours: task.estimateHours,
            labels: task.labels,
            recurrence: task.recurrence,
          }),
        })
          .then(async () => {
            if (!task.assigneeId) return;
            const accessToken = await getAccessToken();
            if (!accessToken) return;
            void sendTaskNotificationEmailFn({
              data: {
                accessToken,
                type: "task_assigned",
                assigneeId: task.assigneeId,
                taskTitle: task.title,
                status: task.status,
                projectName: project?.name,
                appUrl: window.location.origin,
              },
            }).catch(() => {});
          })
          .catch((err: unknown) => {
            toast.error("Failed to create task", {
              description: err instanceof Error ? err.message : "Please try again.",
            });
          });
      }
      logActivity("created task", task.title, task.projectId, task.id);
      touch();
      return task;
    },
    [logActivity, teamUsers, touch],
  );

  const deleteTask = useCallback(
    (id: string) => {
      setTasks((prev) => prev.filter((t) => t.id !== id));
      if (hasApiSession()) {
        void apiRequest(`/api/tasks/${id}`, { method: "DELETE" }).catch(() => setOffline(true));
      }
      setOpenTaskId((cur) => (cur === id ? null : cur));
      touch();
    },
    [touch],
  );

  const duplicateTask = useCallback(
    (id: string) => {
      setTasks((prev) => {
        const t = prev.find((x) => x.id === id);
        if (!t) return prev;
        return [
          {
            ...t,
            id: nextId("t"),
            title: `${t.title} (copy)`,
            updatedAt: new Date().toISOString(),
          },
          ...prev,
        ];
      });
      touch();
    },
    [touch],
  );

  const bulkUpdate = useCallback(
    (ids: string[], patch: Partial<Task>) => {
      setTasks((prev) =>
        prev.map((t) =>
          ids.includes(t.id) ? { ...t, ...patch, updatedAt: new Date().toISOString() } : t,
        ),
      );
      if (hasApiSession()) {
        void Promise.all(
          ids.map((id) =>
            apiRequest(`/api/tasks/${id}`, { method: "PATCH", body: JSON.stringify(patch) }),
          ),
        ).catch(() => setOffline(true));
      }
      touch();
    },
    [touch],
  );

  const bulkDelete = useCallback(
    (ids: string[]) => {
      setTasks((prev) => prev.filter((t) => !ids.includes(t.id)));
      if (hasApiSession()) {
        void Promise.all(
          ids.map((id) => apiRequest(`/api/tasks/${id}`, { method: "DELETE" })),
        ).catch(() => setOffline(true));
      }
      touch();
    },
    [touch],
  );

  const addComment = useCallback(
    (taskId: string, body: string) => {
      const commentId = nextId("c");
      const authorId = teamUsers[0]?.id ?? "";
      const createdAt = new Date().toISOString();
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                comments: [
                  ...t.comments,
                  {
                    id: commentId,
                    authorId,
                    body,
                    createdAt,
                  },
                ],
                updatedAt: createdAt,
              }
            : t,
        ),
      );
      if (supabase && authorId) {
        void supabase
          .from("task_comments")
          .insert({
            id: commentId,
            task_id: taskId,
            author_id: authorId,
            body,
          })
          .then(({ error }) => {
            if (error) {
              toast.error("Failed to save comment", { description: error.message });
            }
          });
      }
      touch();
    },
    [teamUsers, touch],
  );

  const deleteComment = useCallback(
    (taskId: string, commentId: string) => {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId ? { ...t, comments: t.comments.filter((c) => c.id !== commentId) } : t,
        ),
      );
      if (supabase) {
        void supabase
          .from("task_comments")
          .delete()
          .eq("id", commentId)
          .then(({ error }) => {
            if (error) {
              toast.error("Failed to delete comment", { description: error.message });
            }
          });
      }
      touch();
    },
    [touch],
  );

  const toggleSubtask = useCallback(
    (taskId: string, subtaskId: string) => {
      const current = tasksRef.current
        .find((t) => t.id === taskId)
        ?.subtasks.find((s) => s.id === subtaskId);
      const nextDone = current ? !current.done : true;
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                subtasks: t.subtasks.map((s) => (s.id === subtaskId ? { ...s, done: !s.done } : s)),
                updatedAt: new Date().toISOString(),
              }
            : t,
        ),
      );
      if (supabase) {
        void supabase
          .from("task_subtasks")
          .update({ done: nextDone })
          .eq("id", subtaskId)
          .then(({ error }) => {
            if (error) {
              toast.error("Failed to update subtask", { description: error.message });
            }
          });
      }
      touch();
    },
    [touch],
  );

  const addSubtask = useCallback(
    (taskId: string, title: string) => {
      const subtaskId = nextId("s");
      const position = tasksRef.current.find((t) => t.id === taskId)?.subtasks.length ?? 0;
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? { ...t, subtasks: [...t.subtasks, { id: subtaskId, title, done: false }] }
            : t,
        ),
      );
      if (supabase) {
        void supabase
          .from("task_subtasks")
          .insert({
            id: subtaskId,
            task_id: taskId,
            title,
            done: false,
            position,
          })
          .then(({ error }) => {
            if (error) {
              toast.error("Failed to add subtask", { description: error.message });
            }
          });
      }
      touch();
    },
    [touch],
  );

  const removeSubtask = useCallback(
    (taskId: string, subtaskId: string) => {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId ? { ...t, subtasks: t.subtasks.filter((s) => s.id !== subtaskId) } : t,
        ),
      );
      if (supabase) {
        void supabase
          .from("task_subtasks")
          .delete()
          .eq("id", subtaskId)
          .then(({ error }) => {
            if (error) {
              toast.error("Failed to remove subtask", { description: error.message });
            }
          });
      }
      touch();
    },
    [touch],
  );

  const updateProject = useCallback(
    (id: string, patch: Partial<Project>) => {
      setProjects((prev) => {
        const exists = prev.some((p) => p.id === id);
        return exists
          ? prev.map((p) => (p.id === id ? { ...p, ...patch } : p))
          : [...prev, patch as Project];
      });
      if (hasApiSession()) {
        const isNew = !projectsRef.current.some((project) => project.id === id);
        const path = isNew ? "/api/projects" : `/api/projects/${id}`;
        const method = isNew ? "POST" : "PATCH";
        const body: Record<string, unknown> = { id };
        if (patch.name !== undefined) body["name"] = patch.name;
        if (patch.key !== undefined) body["key"] = patch.key;
        if (patch.description !== undefined) body["description"] = patch.description;
        if (patch.status !== undefined) body["status"] = patch.status;
        if (patch.health !== undefined) body["health"] = patch.health;
        if (patch.ownerId !== undefined) body["ownerId"] = patch.ownerId || null;
        if (patch.startDate !== undefined) body["startDate"] = patch.startDate || null;
        if (patch.dueDate !== undefined) body["dueDate"] = patch.dueDate || null;
        void apiRequest(path, {
          method,
          body: JSON.stringify(body),
        }).catch((err: unknown) => {
          toast.error("Failed to save project", {
            description: err instanceof Error ? err.message : "Please try again.",
          });
        });
      }
      touch();
    },
    [touch],
  );

  const deleteProject = useCallback(
    (id: string) => {
      setProjects((prev) => prev.filter((p) => p.id !== id));
      setTasks((prev) => prev.filter((t) => t.projectId !== id));
      if (hasApiSession()) {
        void apiRequest(`/api/projects/${id}`, { method: "DELETE" }).catch(() => setOffline(true));
      }
      touch();
    },
    [touch],
  );

  const markRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    if (supabase) {
      void supabase.from("notifications").update({ is_read: true }).eq("id", id);
    }
  }, []);
  const toggleRead = useCallback((id: string) => {
    setNotifications((prev) => {
      const target = prev.find((n) => n.id === id);
      const nextRead = target ? !target.read : true;
      if (supabase) {
        void supabase
          .from("notifications")
          .update({ is_read: nextRead })
          .eq("id", id)
          .then(({ error }) => {
            if (error) {
              toast.error("Failed to update notification", { description: error.message });
            }
          });
      }
      return prev.map((n) => (n.id === id ? { ...n, read: nextRead } : n));
    });
  }, []);
  const markAllRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    const userId = teamUsers[0]?.id;
    if (supabase && userId) {
      void supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("user_id", userId)
        .eq("is_read", false);
    }
  }, [teamUsers]);
  const updateNotificationPreferences = useCallback(
    (patch: Partial<NotificationPreferences>) => {
      setNotificationPreferences((prev) => {
        const next = { ...prev, ...patch };
        const userId = teamUsers[0]?.id;
        if (supabase && userId) {
          void supabase.from("notification_preferences").upsert({
            user_id: userId,
            task_assignment_emails: next.taskAssignmentEmails,
            project_invitation_emails: next.projectInvitationEmails,
            deadline_reminder_emails: next.deadlineReminderEmails,
            task_update_emails: next.taskUpdateEmails,
            in_app_notifications: next.inAppNotifications,
            updated_at: new Date().toISOString(),
          });
        }
        return next;
      });
    },
    [teamUsers],
  );
  const addView = useCallback(
    (name: string, filters: SavedView["filters"]) => {
      const id = nextId("v");
      setSavedViews((prev) => [...prev, { id, name, filters }]);
      const userId = teamUsers[0]?.id;
      if (supabase && workspaceId && userId) {
        void supabase
          .from("saved_views")
          .insert({
            id,
            workspace_id: workspaceId,
            user_id: userId,
            name,
            filters,
          })
          .then(({ error }) => {
            if (error) {
              toast.error("Failed to save view", { description: error.message });
            }
          });
      }
    },
    [teamUsers, workspaceId],
  );
  const renameView = useCallback((id: string, name: string) => {
    setSavedViews((prev) => prev.map((v) => (v.id === id ? { ...v, name } : v)));
    if (supabase) {
      void supabase
        .from("saved_views")
        .update({ name })
        .eq("id", id)
        .then(({ error }) => {
          if (error) {
            toast.error("Failed to rename view", { description: error.message });
          }
        });
    }
  }, []);
  const removeView = useCallback((id: string) => {
    setSavedViews((prev) => prev.filter((v) => v.id !== id));
    if (supabase) {
      void supabase
        .from("saved_views")
        .delete()
        .eq("id", id)
        .then(({ error }) => {
          if (error) {
            toast.error("Failed to delete view", { description: error.message });
          }
        });
    }
  }, []);
  const addMember = useCallback(
    (name: string, email: string, role: User["role"], title?: string) => {
      const colors = ["#F59E0B", "#3B82F6", "#10B981", "#8B5CF6", "#EC4899", "#6366F1"];
      const normalizedEmail = email.trim();
      const fallbackName = normalizedEmail.split("@")[0] ?? "User";
      const displayName = name.trim() || fallbackName;
      const initials =
        displayName
          .split(" ")
          .map((n) => n[0] ?? "")
          .join("")
          .toUpperCase()
          .slice(0, 2) || "U";
      const newUser: User = {
        id: nextId("u"),
        name: displayName,
        email: normalizedEmail,
        initials,
        role: role || "Member",
        title: title?.trim() || "Team Member",
        presence: "online",
        timezone: "UTC",
        color: colors[Math.floor(Math.random() * colors.length)] ?? "#F59E0B",
      };
      setTeamUsers((prev) => [...prev, newUser]);

      const inviterId = teamUsers[0]?.id;
      const workspaceName = workspaces.find((w) => w.id === workspaceId)?.name;
      if (supabase && workspaceId && inviterId && normalizedEmail) {
        void supabase
          .from("workspace_invitations")
          .insert({
            workspace_id: workspaceId,
            email: normalizedEmail.toLowerCase(),
            role: newUser.role,
            invited_by: inviterId,
          })
          .select("token")
          .single()
          .then(async ({ data: inviteRow, error }) => {
            if (error) {
              toast.error("Failed to create invitation", { description: error.message });
              return;
            }
            toast.success(`Invitation created for ${normalizedEmail}`);
            const accessToken = await getAccessToken();
            if (!accessToken) return;
            void sendProjectInviteEmailFn({
              data: {
                accessToken,
                recipientEmail: normalizedEmail,
                recipientName: displayName,
                workspaceName,
                role: newUser.role,
                inviteToken: inviteRow?.token,
                appUrl: window.location.origin,
              },
            })
              .then((res) => {
                if (res.status === "sent") {
                  toast.success(`Invite email sent to ${normalizedEmail}`);
                }
              })
              .catch(() => {});
          });
      }

      touch();
      return newUser;
    },
    [teamUsers, touch, workspaceId, workspaces],
  );
  const removeMember = useCallback(
    (id: string) => setTeamUsers((prev) => prev.filter((u) => u.id !== id)),
    [],
  );
  const changeRole = useCallback(
    (id: string, role: User["role"]) =>
      setTeamUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role } : u))),
    [],
  );

  const value: AppState = useMemo(() => {
    const currentUser: User = teamUsers[0] ?? {
      id: "",
      name: "",
      email: "",
      initials: "",
      role: "Owner",
      title: "",
      presence: "offline",
      timezone: "UTC",
      color: "bg-muted text-muted-foreground",
    };
    return {
      users: teamUsers,
      currentUser,
      workspaces,
      workspaceId,
      setWorkspaceId,
      projects,
      tasks,
      files,
      activities,
      notifications,
      notificationPreferences,
      updateNotificationPreferences,
      savedViews,
      commitments,
      assumptions,
      decisions,
      addCommitment,
      addAssumption,
      addDecision,
      templates: [],
      labels: [],
      theme,
      setTheme: setThemeState,
      sync,
      isHydrating,
      offline,
      setOffline,
      createTask,
      updateTask: patchTask,
      deleteTask,
      duplicateTask,
      bulkUpdate,
      bulkDelete,
      addComment,
      deleteComment,
      toggleSubtask,
      addSubtask,
      removeSubtask,
      updateProject,
      deleteProject,
      markRead,
      toggleRead,
      markAllRead,
      addView,
      renameView,
      removeView,
      addMember,
      removeMember,
      changeRole,
      openTaskId,
      openTask: setOpenTaskId,
      newTaskOpen,
      setNewTaskOpen,
      newTaskDefaults,
      paletteOpen,
      setPaletteOpen,
      aiOpen,
      setAiOpen,
    };
  }, [
    teamUsers,
    workspaces,
    workspaceId,
    projects,
    tasks,
    files,
    activities,
    notifications,
    notificationPreferences,
    updateNotificationPreferences,
    savedViews,
    commitments,
    assumptions,
    decisions,
    theme,
    sync,
    isHydrating,
    offline,
    openTaskId,
    newTaskOpen,
    newTaskDefaults,
    paletteOpen,
    aiOpen,
    patchTask,
    createTask,
    deleteTask,
    duplicateTask,
    bulkUpdate,
    bulkDelete,
    addComment,
    deleteComment,
    toggleSubtask,
    addSubtask,
    removeSubtask,
    updateProject,
    deleteProject,
    markRead,
    toggleRead,
    markAllRead,
    addView,
    renameView,
    removeView,
    addMember,
    removeMember,
    changeRole,
    addCommitment,
    addAssumption,
    addDecision,
    setNewTaskOpen,
    setAiOpen,
  ]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

export function useProjectProgress(projectId: string) {
  const { tasks } = useApp();
  const list = tasks.filter((t) => t.projectId === projectId);
  const done = list.filter((t) => t.status === "completed").length;
  return {
    total: list.length,
    done,
    open: list.length - done,
    percent: list.length ? Math.round((done / list.length) * 100) : 0,
  };
}

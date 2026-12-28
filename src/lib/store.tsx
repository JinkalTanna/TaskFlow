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
import type {
  Activity,
  Assumption,
  AppNotification,
  Commitment,
  Decision,
  NotificationPreferences,
  Project,
  SavedView,
  Task,
  TaskFile,
  TaskPriority,
  TaskStatus,
  User,
  Workspace,
} from "@/data/types";
import { apiRequest, getAccessToken, hasApiSession } from "@/lib/api";
import { sendTaskNotificationEmailFn, sendWelcomeEmailFn } from "@/lib/email-actions";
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
};
type ApiTask = {
  id: string;
  project_id: string;
  title: string;
  description: string;
  status: Task["status"];
  priority: Task["priority"];
  assignee_id: string | null;
  due_date: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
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
  ownerId: "",
  memberIds: [],
  startDate: "",
  dueDate: "",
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
  startDate: null,
  dueDate: task.due_date,
  estimateHours: 0,
  labels: [],
  subtasks: [],
  comments: [],
  blockedBy: [],
  blocks: [],
  relatedTo: [],
  recurrence: "none",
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
      setOffline(false);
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
      if (!hasApiSession()) return;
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
          setWorkspaceId(data.workspaceId);
          setWorkspaces([
            { ...data.workspace, initials: data.workspace.name.slice(0, 2).toUpperCase() },
          ]);
          setTeamUsers([fromApiUser(data.user)]);
          setProjects(data.projects.map(fromApiProject));
          setTasks(data.tasks.map(fromApiTask));
          setCommitments(data.commitments.map(fromApiCommitment));
          setAssumptions(data.assumptions.map(fromApiAssumption));
          setDecisions(data.decisions.map(fromApiDecision));
          setOffline(false);
          void loadNotificationsAndPrefs(data.user.id);
        })
        .catch(() => active && setOffline(true));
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
      setActivities((prev) => [
        {
          id: nextId("a"),
          actorId: teamUsers[0]?.id ?? "",
          action,
          target,
          projectId,
          taskId,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ]);
    },
    [teamUsers],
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
        void apiRequest(`/api/tasks/${id}`, {
          method: "PATCH",
          body: JSON.stringify(patch),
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
            const projectName = projectsRef.current.find((p) => p.id === previous.projectId)?.name;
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
          .catch(() => setOffline(true));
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
            dueDate: task.dueDate,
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
          .catch(() => setOffline(true));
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
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                comments: [
                  ...t.comments,
                  {
                    id: nextId("c"),
                    authorId: teamUsers[0]?.id ?? "",
                    body,
                    createdAt: new Date().toISOString(),
                  },
                ],
                updatedAt: new Date().toISOString(),
              }
            : t,
        ),
      );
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
      touch();
    },
    [touch],
  );

  const toggleSubtask = useCallback(
    (taskId: string, subtaskId: string) => {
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
      touch();
    },
    [touch],
  );

  const addSubtask = useCallback(
    (taskId: string, title: string) => {
      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? { ...t, subtasks: [...t.subtasks, { id: nextId("s"), title, done: false }] }
            : t,
        ),
      );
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
        void apiRequest(path, {
          method,
          body: JSON.stringify({
            id,
            name: patch.name,
            key: patch.key,
            description: patch.description,
            status: patch.status,
            health: patch.health,
          }),
        }).catch(() => setOffline(true));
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
    (name: string, filters: SavedView["filters"]) =>
      setSavedViews((prev) => [...prev, { id: nextId("v"), name, filters }]),
    [],
  );
  const renameView = useCallback(
    (id: string, name: string) =>
      setSavedViews((prev) => prev.map((v) => (v.id === id ? { ...v, name } : v))),
    [],
  );
  const removeView = useCallback(
    (id: string) => setSavedViews((prev) => prev.filter((v) => v.id !== id)),
    [],
  );
  const addMember = useCallback(
    (name: string, email: string, role: User["role"], title?: string) => {
      const colors = ["#F59E0B", "#3B82F6", "#10B981", "#8B5CF6", "#EC4899", "#6366F1"];
      const fallbackName = email.split("@")[0] ?? "User";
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
        email: email.trim(),
        initials,
        role: role || "Member",
        title: title?.trim() || "Team Member",
        presence: "online",
        timezone: "UTC",
        color: colors[Math.floor(Math.random() * colors.length)] ?? "#F59E0B",
      };
      setTeamUsers((prev) => [...prev, newUser]);
      touch();
      return newUser;
    },
    [touch],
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

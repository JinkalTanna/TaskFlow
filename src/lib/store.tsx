import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  activities as seedActivities,
  allLabels,
  currentUserId,
  files as seedFiles,
  notifications as seedNotifications,
  projects as seedProjects,
  savedViews as seedViews,
  taskTemplates,
  tasks as seedTasks,
  users,
  workspaces,
} from "@/data/mock";
import type {
  Activity,
  AppNotification,
  Project,
  SavedView,
  Task,
  TaskFile,
  TaskPriority,
  TaskStatus,
  User,
} from "@/data/types";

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
  workspaces: typeof workspaces;
  workspaceId: string;
  setWorkspaceId: (id: string) => void;
  projects: Project[];
  tasks: Task[];
  files: TaskFile[];
  activities: Activity[];
  notifications: AppNotification[];
  savedViews: SavedView[];
  templates: typeof taskTemplates;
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
const nextId = (prefix: string) => `${prefix}-${++idCounter}`;

export function AppProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[]>(seedProjects);
  const [tasks, setTasks] = useState<Task[]>(seedTasks);
  const [files] = useState<TaskFile[]>(seedFiles);
  const [activities, setActivities] = useState<Activity[]>(seedActivities);
  const [notifications, setNotifications] = useState<AppNotification[]>(seedNotifications);
  const [savedViews, setSavedViews] = useState<SavedView[]>(seedViews);
  const [teamUsers, setTeamUsers] = useState<User[]>(users);
  const [workspaceId, setWorkspaceId] = useState(workspaces[0]?.id ?? "ws-1");
  const [theme, setThemeState] = useState<Theme>("system");
  const [sync, setSync] = useState<SyncState>("idle");
  const [offline, setOffline] = useState(false);
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [newTaskOpen, setNewTaskOpenState] = useState(false);
  const [newTaskDefaults, setNewTaskDefaults] = useState<Partial<NewTaskInput>>({});
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [aiOpen, setAiOpenState] = useState(false);

  // Keep a ref to projects so callbacks don't go stale
  const projectsRef = useRef(projects);
  useEffect(() => { projectsRef.current = projects; }, [projects]);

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

  const touch = useCallback(() => {
    setSync("saving");
    window.setTimeout(() => setSync("saved"), 500);
    window.setTimeout(() => setSync("idle"), 2600);
  }, []);

  const logActivity = useCallback((action: string, target: string, projectId: string | null, taskId: string | null) => {
    setActivities((prev) => [
      {
        id: nextId("a"),
        actorId: currentUserId,
        action,
        target,
        projectId,
        taskId,
        createdAt: new Date().toISOString(),
      },
      ...prev,
    ]);
  }, []);

  const patchTask = useCallback(
    (id: string, patch: Partial<Task>) => {
      setTasks((prev) =>
        prev.map((t) => (t.id === id ? { ...t, ...patch, updatedAt: new Date().toISOString() } : t)),
      );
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

  const createTask = useCallback((input: NewTaskInput): Task => {
    const project = projectsRef.current.find((p) => p.id === input.projectId) ?? projectsRef.current[0] ?? seedProjects[0];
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
      createdById: currentUserId,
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
    logActivity("created task", task.title, task.projectId, task.id);
    touch();
    return task;
  }, [logActivity, touch]);

  const deleteTask = useCallback((id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    setOpenTaskId((cur) => (cur === id ? null : cur));
    touch();
  }, [touch]);

  const duplicateTask = useCallback((id: string) => {
    setTasks((prev) => {
      const t = prev.find((x) => x.id === id);
      if (!t) return prev;
      return [{ ...t, id: nextId("t"), title: `${t.title} (copy)`, updatedAt: new Date().toISOString() }, ...prev];
    });
    touch();
  }, [touch]);

  const bulkUpdate = useCallback((ids: string[], patch: Partial<Task>) => {
    setTasks((prev) =>
      prev.map((t) => (ids.includes(t.id) ? { ...t, ...patch, updatedAt: new Date().toISOString() } : t)),
    );
    touch();
  }, [touch]);

  const bulkDelete = useCallback((ids: string[]) => {
    setTasks((prev) => prev.filter((t) => !ids.includes(t.id)));
    touch();
  }, [touch]);

  const addComment = useCallback((taskId: string, body: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              comments: [
                ...t.comments,
                { id: nextId("c"), authorId: currentUserId, body, createdAt: new Date().toISOString() },
              ],
              updatedAt: new Date().toISOString(),
            }
          : t,
      ),
    );
    touch();
  }, [touch]);

  const deleteComment = useCallback((taskId: string, commentId: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId ? { ...t, comments: t.comments.filter((c) => c.id !== commentId) } : t,
      ),
    );
    touch();
  }, [touch]);

  const toggleSubtask = useCallback((taskId: string, subtaskId: string) => {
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
  }, [touch]);

  const addSubtask = useCallback((taskId: string, title: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId ? { ...t, subtasks: [...t.subtasks, { id: nextId("s"), title, done: false }] } : t,
      ),
    );
    touch();
  }, [touch]);

  const removeSubtask = useCallback((taskId: string, subtaskId: string) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, subtasks: t.subtasks.filter((s) => s.id !== subtaskId) } : t)),
    );
    touch();
  }, [touch]);

  const updateProject = useCallback((id: string, patch: Partial<Project>) => {
    setProjects((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    touch();
  }, [touch]);

  const deleteProject = useCallback((id: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== id));
    setTasks((prev) => prev.filter((t) => t.projectId !== id));
    touch();
  }, [touch]);

  const markRead = useCallback((id: string) => setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n))), []);
  const markAllRead = useCallback(() => setNotifications((prev) => prev.map((n) => ({ ...n, read: true }))), []);
  const addView = useCallback((name: string, filters: SavedView["filters"]) => setSavedViews((prev) => [...prev, { id: nextId("v"), name, filters }]), []);
  const renameView = useCallback((id: string, name: string) => setSavedViews((prev) => prev.map((v) => (v.id === id ? { ...v, name } : v))), []);
  const removeView = useCallback((id: string) => setSavedViews((prev) => prev.filter((v) => v.id !== id)), []);
  const addMember = useCallback((name: string, email: string, role: User["role"], title?: string) => {
    const colors = ["#F59E0B", "#3B82F6", "#10B981", "#8B5CF6", "#EC4899", "#6366F1"];
    const initials = (name.trim() || email.split("@")[0]).split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2) || "U";
    const newUser: User = {
      id: nextId("u"),
      name: name.trim() || email.split("@")[0],
      email: email.trim(),
      initials,
      role: role || "Member",
      title: title?.trim() || "Team Member",
      presence: "online",
      timezone: "UTC",
      color: colors[Math.floor(Math.random() * colors.length)],
    };
    setTeamUsers((prev) => [...prev, newUser]);
    touch();
    return newUser;
  }, [touch]);
  const removeMember = useCallback((id: string) => setTeamUsers((prev) => prev.filter((u) => u.id !== id)), []);
  const changeRole = useCallback((id: string, role: User["role"]) => setTeamUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role } : u))), []);

  const value: AppState = useMemo(() => {
    const currentUser: User = teamUsers.find((u) => u.id === currentUserId) ?? teamUsers[0] ?? users[0]!;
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
      savedViews,
      templates: taskTemplates,
      labels: allLabels,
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
    workspaceId,
    projects,
    tasks,
    files,
    activities,
    notifications,
    savedViews,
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

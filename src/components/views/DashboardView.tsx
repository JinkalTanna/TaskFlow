import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowUpRight,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  FolderKanban,
  ListChecks,
  Plus,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { PriorityBadge, UserAvatar, ProgressBar } from "@/components/common/bits";
import { useApp } from "@/lib/store";
import {
  formatShortDate,
  healthClasses,
  healthLabels,
  isOverdue,
  priorityOrder,
  relativeTime,
  toDateKey,
} from "@/lib/format";
import type { Task } from "@/data/types";
import { toast } from "sonner";

export function DashboardView() {
  const {
    tasks,
    projects,
    users,
    currentUser,
    canEdit,
    activities,
    setAiOpen,
    openTask,
    updateTask,
    createTask,
  } = useApp();

  const [quickTitle, setQuickTitle] = useState("");
  const [adding, setAdding] = useState(false);

  const stats = useMemo(() => {
    const open = tasks.filter((t) => t.status !== "completed");
    const completed = tasks.length - open.length;
    const today = toDateKey();
    const weekAhead = toDateKey(new Date(Date.now() + 7 * 86400000));
    const overdue = open.filter((t) => isOverdue(t.dueDate, t.status)).length;
    const urgent = open.filter((t) => t.priority === "urgent").length;
    return {
      open: open.length,
      completed,
      inProgress: open.filter((t) => t.status === "in_progress").length,
      dueSoon: open.filter((t) => t.dueDate && t.dueDate >= today && t.dueDate <= weekAhead).length,
      overdue,
      urgent,
      // A task that is both urgent and overdue counts once.
      attention: open.filter((t) => t.priority === "urgent" || isOverdue(t.dueDate, t.status))
        .length,
      completionRate: tasks.length ? Math.round((completed / tasks.length) * 100) : 0,
    };
  }, [tasks]);

  const priorityTasks = useMemo(
    () =>
      tasks
        .filter(
          (t) => (t.priority === "urgent" || t.priority === "high") && t.status !== "completed",
        )
        .sort(
          (a, b) =>
            priorityOrder.indexOf(a.priority) - priorityOrder.indexOf(b.priority) ||
            (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"),
        )
        .slice(0, 6),
    [tasks],
  );

  const activeProjects = useMemo(() => projects.filter((p) => p.status === "active"), [projects]);
  const quickProject = activeProjects[0] ?? projects[0];

  const todayStr = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
  const firstName = currentUser.name.split(" ")[0];

  const completeTask = async (task: Task) => {
    const previous = task.status;
    if (!(await updateTask(task.id, { status: "completed" }))) return;
    toast.success("Task completed", {
      description: task.title,
      action: { label: "Undo", onClick: () => void updateTask(task.id, { status: previous }) },
    });
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adding || !quickTitle.trim() || !quickProject) return;
    setAdding(true);
    const created = await createTask({
      title: quickTitle.trim(),
      projectId: quickProject.id,
      status: "todo",
      priority: "medium",
      assigneeId: currentUser.id,
      dueDate: toDateKey(new Date(Date.now() + 86400000)),
    });
    setAdding(false);
    if (!created) return;
    setQuickTitle("");
    toast.success(`Task added to ${quickProject.name}`, { description: created.title });
  };

  if (projects.length === 0 && tasks.length === 0) {
    return (
      <div className="space-y-6">
        <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-brand/10 via-primary/5 to-card p-8 shadow-xs sm:p-12">
          <div className="mx-auto flex max-w-xl flex-col items-center space-y-5 text-center">
            <div className="grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand shadow-xs">
              <FolderKanban className="size-7" aria-hidden />
            </div>
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-background/80 px-2.5 py-0.5 text-xs text-muted-foreground backdrop-blur">
                <CalendarIcon className="size-3.5 text-brand" aria-hidden /> {todayStr}
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                {canEdit
                  ? "Welcome to TaskFlow — create your first project"
                  : "Welcome to TaskFlow"}
              </h1>
              <p className="text-sm text-muted-foreground">
                {canEdit
                  ? `Hi ${firstName}! Your workspace is ready. Start by creating a project to organize tasks, milestones, and team updates.`
                  : `Hi ${firstName}! There are no projects in this workspace yet. You have view-only access.`}
              </p>
            </div>
            {canEdit && (
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <Button asChild size="lg" className="gap-2">
                  <Link to="/projects">
                    <Plus className="size-4" aria-hidden />
                    Go to projects
                  </Link>
                </Button>
                <Button asChild variant="outline" size="lg" className="gap-2">
                  <Link to="/settings">
                    Explore settings
                    <ArrowUpRight className="size-4" aria-hidden />
                  </Link>
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  const kpis = [
    {
      label: "Open Tasks",
      value: stats.open,
      detail: `${stats.dueSoon} due in the next 7 days`,
      icon: ListChecks,
      tone: "bg-brand-soft text-brand",
    },
    {
      label: "In Progress",
      value: stats.inProgress,
      detail: `${activeProjects.length} active ${activeProjects.length === 1 ? "project" : "projects"}`,
      icon: Clock,
      tone: "bg-info-soft text-info",
    },
    {
      label: "Task Completion",
      value: `${stats.completionRate}%`,
      detail: `${stats.completed} of ${tasks.length} completed`,
      icon: CheckCircle2,
      tone: "bg-success-soft text-success",
    },
    {
      label: "Needs Attention",
      value: stats.attention,
      detail: `${stats.overdue} overdue, ${stats.urgent} urgent`,
      icon: AlertCircle,
      tone: "bg-danger-soft text-danger",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-r from-brand/10 via-primary/5 to-card p-6 shadow-xs">
        <div className="relative z-10 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-background/80 px-2.5 py-0.5 text-xs text-muted-foreground backdrop-blur">
              <CalendarIcon className="size-3.5 text-brand" aria-hidden /> {todayStr}
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Welcome back, {firstName}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              onClick={() => setAiOpen(true)}
              className="gap-1.5 border-border/80 bg-background/90 backdrop-blur hover:bg-accent"
            >
              <Sparkles className="size-4 text-brand" aria-hidden /> Workspace briefing
            </Button>
            <Button variant="secondary" asChild>
              <Link to="/tasks">
                <ListChecks className="size-4 mr-1.5" aria-hidden /> View tasks
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <Card key={kpi.label} className="border-border/80 bg-card shadow-xs">
            <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                {kpi.label}
              </CardTitle>
              <div className={`grid size-7 shrink-0 place-items-center rounded-lg ${kpi.tone}`}>
                <kpi.icon className="size-4" aria-hidden />
              </div>
            </CardHeader>
            <CardContent className="space-y-1">
              <div className="text-2xl font-bold tracking-tight">{kpi.value}</div>
              <div className="text-[11px] text-muted-foreground">{kpi.detail}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Quick add */}
      {canEdit && quickProject && (
        <form onSubmit={handleQuickAdd} className="flex gap-2">
          <Input
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
            maxLength={500}
            placeholder={`Quick add to ${quickProject.name}, assigned to you, due tomorrow…`}
            aria-label={`New task title (added to ${quickProject.name}, due tomorrow)`}
            className="h-9 min-w-0 bg-card text-xs"
          />
          <Button type="submit" size="sm" className="h-9 gap-1" disabled={adding}>
            <Plus className="size-3.5" aria-hidden /> Add
          </Button>
        </form>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Priority Focus */}
        <Card className="lg:col-span-2 border-border/80 bg-card shadow-xs flex flex-col">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-semibold">Priority Focus</CardTitle>
              <CardDescription className="text-xs">
                Open urgent and high priority tasks
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild className="h-7 text-xs px-2">
              <Link to="/tasks">All tasks</Link>
            </Button>
          </CardHeader>
          <CardContent className="flex-1 space-y-2.5 pt-1">
            {priorityTasks.length === 0 ? (
              <div className="flex h-40 flex-col items-center justify-center text-center text-xs text-muted-foreground">
                <CheckCircle2 className="size-8 text-success mb-2" aria-hidden />
                No open urgent or high priority tasks.
              </div>
            ) : (
              priorityTasks.map((t) => {
                const proj = projects.find((p) => p.id === t.projectId);
                const isLate = isOverdue(t.dueDate, t.status);
                return (
                  <div
                    key={t.id}
                    className="group flex items-center gap-2.5 rounded-lg border border-border/70 bg-surface/60 p-2.5 transition-all hover:border-brand/40 hover:bg-surface"
                  >
                    {canEdit && (
                      <Checkbox
                        checked={false}
                        onCheckedChange={() => void completeTask(t)}
                        aria-label={`Mark "${t.title}" as completed`}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => openTask(t.id)}
                      className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-xs font-medium text-foreground group-hover:text-brand transition-colors">
                          {t.title}
                        </span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] text-muted-foreground">
                          <span className="font-mono">{t.key}</span>
                          <span aria-hidden>•</span>
                          <span>{proj?.name ?? "No Project"}</span>
                          {t.dueDate && (
                            <>
                              <span aria-hidden>•</span>
                              <span className={isLate ? "font-semibold text-danger" : ""}>
                                Due {formatShortDate(t.dueDate)}
                              </span>
                            </>
                          )}
                        </span>
                      </span>
                      <PriorityBadge priority={t.priority} />
                    </button>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Activity Feed */}
        <Card className="border-border/80 bg-card shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">Workspace Activity</CardTitle>
            <CardDescription className="text-xs">Recent changes</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {activities.length === 0 && (
              <p className="text-xs text-muted-foreground">No activity recorded yet.</p>
            )}
            {activities.slice(0, 6).map((act) => {
              const actor = users.find((u) => u.id === act.actorId);
              return (
                <div key={act.id} className="flex items-start gap-3 text-xs">
                  <UserAvatar user={actor} size="sm" />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-foreground leading-snug break-words">
                      <span className="font-semibold">{actor?.name ?? "User"}</span>{" "}
                      <span className="text-muted-foreground">{act.action}</span>{" "}
                      <span className="font-medium text-foreground">{act.target}</span>
                    </p>
                    <span className="text-[10px] text-muted-foreground">
                      {relativeTime(act.createdAt)}
                    </span>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Project Health & Progress */}
      <Card className="border-border/80 bg-card shadow-xs">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <CardTitle className="text-base font-semibold">Active Projects Progress</CardTitle>
            <CardDescription className="text-xs">Task completion and health</CardDescription>
          </div>
          <Button variant="ghost" size="sm" asChild className="text-xs">
            <Link to="/projects">
              All Projects <ArrowUpRight className="size-3.5 ml-1" aria-hidden />
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {activeProjects.length === 0 && (
            <p className="text-xs text-muted-foreground">No active projects.</p>
          )}
          {activeProjects.map((p) => {
            const projTasks = tasks.filter((t) => t.projectId === p.id);
            const done = projTasks.filter((t) => t.status === "completed").length;
            const percent = projTasks.length ? Math.round((done / projTasks.length) * 100) : 0;
            return (
              <div
                key={p.id}
                className="space-y-2 rounded-xl border border-border/70 bg-surface/40 p-3.5 transition-all hover:bg-surface"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand text-[10px] font-bold">
                      {p.key}
                    </div>
                    <div className="min-w-0">
                      <Link
                        to="/projects/$id"
                        params={{ id: p.id }}
                        className="text-sm font-semibold text-foreground hover:text-brand transition-colors truncate block"
                      >
                        {p.name}
                      </Link>
                      <div className="text-[11px] text-muted-foreground">
                        {done} of {projTasks.length} tasks completed ({percent}%)
                      </div>
                    </div>
                  </div>

                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${healthClasses(
                      p.health,
                    )}`}
                  >
                    <span className="size-1.5 rounded-full bg-current" aria-hidden />
                    {healthLabels[p.health]}
                  </span>
                </div>
                <ProgressBar value={percent} className="h-2" />
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}

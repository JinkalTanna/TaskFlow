import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowUpRight,
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  Filter,
  FolderKanban,
  ListChecks,
  Plus,
  Search,
  Sparkles,
  TrendingUp,
  Users,
  Zap,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
  Cell,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { PriorityBadge, StatusBadge, UserAvatar, ProgressBar } from "@/components/common/bits";
import { useApp } from "@/lib/store";
import {
  formatDate,
  formatShortDate,
  healthClasses,
  healthLabels,
  isOverdue,
  relativeTime,
} from "@/lib/format";
import { toast } from "sonner";

export function DashboardView() {
  const {
    tasks,
    projects,
    users,
    currentUser,
    activities,
    setAiOpen,
    openTask,
    updateTask,
    createTask,
  } = useApp();

  const [taskTab, setTaskTab] = useState<"all" | "mine" | "in_progress" | "due_soon" | "completed">(
    "all",
  );
  const [taskSearch, setTaskSearch] = useState("");
  const [quickTitle, setQuickTitle] = useState("");

  const stats = useMemo(() => {
    const total = tasks.length;
    const completed = tasks.filter((t) => t.status === "completed").length;
    const inProgress = tasks.filter((t) => t.status === "in_progress").length;
    const todo = tasks.filter((t) => t.status === "todo").length;
    const urgent = tasks.filter((t) => t.priority === "urgent" && t.status !== "completed").length;
    const overdue = tasks.filter((t) => isOverdue(t.dueDate, t.status)).length;
    const completionRate = total > 0 ? Math.round((completed / total) * 100) : 0;

    return { total, completed, inProgress, todo, urgent, overdue, completionRate };
  }, [tasks]);

  const urgentTasks = useMemo(() => {
    return tasks
      .filter((t) => (t.priority === "urgent" || t.priority === "high") && t.status !== "completed")
      .slice(0, 5);
  }, [tasks]);

  // Chart data for weekly activity & velocity
  const chartData = [
    { day: "Mon", completed: 4, created: 3 },
    { day: "Tue", completed: 7, created: 5 },
    { day: "Wed", completed: 5, created: 6 },
    { day: "Thu", completed: 9, created: 4 },
    { day: "Fri", completed: 8, created: 7 },
    { day: "Sat", completed: 3, created: 1 },
    { day: "Sun", completed: 2, created: 2 },
  ];

  const projectStatusData = useMemo(() => {
    return projects.map((p) => {
      const projTasks = tasks.filter((t) => t.projectId === p.id);
      const done = projTasks.filter((t) => t.status === "completed").length;
      const pct = projTasks.length > 0 ? Math.round((done / projTasks.length) * 100) : 0;
      return {
        id: p.id,
        name: p.name,
        key: p.key,
        health: p.health,
        status: p.status,
        total: projTasks.length,
        done,
        percent: pct,
        dueDate: p.dueDate,
      };
    });
  }, [projects, tasks]);

  const todayStr = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });

  if (projects.length === 0 && tasks.length === 0) {
    return (
      <div className="space-y-6">
        <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-br from-brand/10 via-primary/5 to-card p-8 shadow-xs sm:p-12">
          <div className="mx-auto flex max-w-xl flex-col items-center space-y-5 text-center">
            <div className="grid size-14 place-items-center rounded-2xl bg-brand-soft text-brand shadow-xs">
              <FolderKanban className="size-7" />
            </div>
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-background/80 px-2.5 py-0.5 text-xs text-muted-foreground backdrop-blur">
                <CalendarIcon className="size-3.5 text-brand" /> {todayStr}
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                Welcome to TaskFlow — create your first project
              </h1>
              <p className="text-sm text-muted-foreground">
                Hi {currentUser.name.split(" ")[0]}! Your workspace is ready. Start by creating a
                project to organize tasks, milestones, and team updates—or configure your workspace
                preferences first.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Button asChild size="lg" className="gap-2">
                <Link to="/projects">
                  <Plus className="size-4" />
                  Create project
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="gap-2">
                <Link to="/settings">
                  Explore settings
                  <ArrowUpRight className="size-4" />
                </Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Hero Welcome Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-border bg-gradient-to-r from-brand/10 via-primary/5 to-card p-6 shadow-xs">
        <div className="relative z-10 flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-background/80 px-2.5 py-0.5 text-xs text-muted-foreground backdrop-blur">
              <CalendarIcon className="size-3.5 text-brand" /> {todayStr}
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Welcome back, {currentUser.name.split(" ")[0]} 👋
            </h1>
            <p className="text-sm text-muted-foreground">
              You have <span className="font-semibold text-foreground">{stats.urgent} urgent</span>{" "}
              and{" "}
              <span className="font-semibold text-foreground">{stats.inProgress} in-progress</span>{" "}
              tasks requiring attention today.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              onClick={() => setAiOpen(true)}
              className="gap-1.5 border-border/80 bg-background/90 backdrop-blur hover:bg-accent"
            >
              <Sparkles className="size-4 text-brand" /> AI Briefing
            </Button>
            <Button variant="secondary" asChild className="hidden sm:inline-flex">
              <Link to="/tasks">
                <ListChecks className="size-4 mr-1.5" /> View Board
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* 4 Top KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="border-border/80 bg-card shadow-xs transition-all hover:shadow-md">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Active Tasks
            </CardTitle>
            <div className="grid size-7 place-items-center rounded-lg bg-brand-soft text-brand">
              <ListChecks className="size-4" />
            </div>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-2xl font-bold tracking-tight">{stats.total}</div>
            <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <span className="font-medium text-success inline-flex items-center gap-0.5">
                <TrendingUp className="size-3" /> +8%
              </span>{" "}
              vs last week
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/80 bg-card shadow-xs transition-all hover:shadow-md">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">In Progress</CardTitle>
            <div className="grid size-7 place-items-center rounded-lg bg-info-soft text-info">
              <Clock className="size-4" />
            </div>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-2xl font-bold tracking-tight">{stats.inProgress}</div>
            <div className="text-[11px] text-muted-foreground">
              Across {projects.length} active projects
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/80 bg-card shadow-xs transition-all hover:shadow-md">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Sprint Completion
            </CardTitle>
            <div className="grid size-7 place-items-center rounded-lg bg-success-soft text-success">
              <CheckCircle2 className="size-4" />
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="text-2xl font-bold tracking-tight">{stats.completionRate}%</div>
            <ProgressBar value={stats.completionRate} className="h-1.5" />
          </CardContent>
        </Card>

        <Card className="border-border/80 bg-card shadow-xs transition-all hover:shadow-md">
          <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              Needs Attention
            </CardTitle>
            <div className="grid size-7 place-items-center rounded-lg bg-danger-soft text-danger">
              <AlertCircle className="size-4" />
            </div>
          </CardHeader>
          <CardContent className="space-y-1">
            <div className="text-2xl font-bold tracking-tight text-danger">
              {stats.urgent + stats.overdue}
            </div>
            <div className="text-[11px] text-muted-foreground">
              {stats.overdue} overdue, {stats.urgent} urgent
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Dashboard Task Bar Widget */}
      <Card className="border-border/80 bg-card shadow-xs">
        <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <div className="grid size-6 place-items-center rounded bg-brand text-brand-foreground font-bold text-xs">
                <ListChecks className="size-3.5" />
              </div>
              <CardTitle className="text-base font-semibold">Dashboard Task Bar</CardTitle>
            </div>
            <CardDescription className="text-xs">
              Quick access to workspace tasks and active tickets
            </CardDescription>
          </div>

          {/* Inline Quick Add */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!quickTitle.trim()) return;
              const newTask = createTask({
                title: quickTitle.trim(),
                projectId: projects[0]?.id || "p-1",
                status: "todo",
                priority: "medium",
                assigneeId: currentUser.id,
                dueDate: new Date(Date.now() + 86400000).toISOString().split("T")[0] ?? null,
              });
              setQuickTitle("");
              toast.success("Task added to dashboard task bar", { description: newTask.title });
            }}
            className="flex items-center gap-2 w-full sm:w-auto"
          >
            <div className="relative w-full sm:w-72">
              <Input
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                placeholder="+ Add task directly to dashboard…"
                className="h-8 text-xs pr-8"
              />
              <Button
                type="submit"
                size="icon"
                variant="ghost"
                className="absolute right-0.5 top-0.5 size-7 text-brand"
              >
                <Plus className="size-3.5" />
              </Button>
            </div>
          </form>
        </CardHeader>

        <CardContent className="space-y-3">
          {/* Tabs & Search Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-3">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {[
                { id: "all", label: "All Tasks", count: tasks.length },
                {
                  id: "mine",
                  label: "Assigned to Me",
                  count: tasks.filter((t) => t.assigneeId === currentUser.id).length,
                },
                {
                  id: "in_progress",
                  label: "In Progress",
                  count: tasks.filter((t) => t.status === "in_progress").length,
                },
                {
                  id: "due_soon",
                  label: "Due Soon",
                  count: tasks.filter((t) => t.dueDate && t.status !== "completed").length,
                },
                {
                  id: "completed",
                  label: "Completed",
                  count: tasks.filter((t) => t.status === "completed").length,
                },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTaskTab(tab.id as typeof taskTab)}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                    taskTab === tab.id
                      ? "bg-brand text-brand-foreground shadow-xs"
                      : "bg-surface text-muted-foreground hover:bg-accent hover:text-foreground"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                      taskTab === tab.id
                        ? "bg-brand-foreground/20 text-brand-foreground"
                        : "bg-muted text-muted-foreground"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-48">
              <Search className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={taskSearch}
                onChange={(e) => setTaskSearch(e.target.value)}
                placeholder="Search task bar…"
                className="h-7 pl-8 text-xs"
              />
            </div>
          </div>

          {/* Task Bar Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-surface text-muted-foreground">
                <tr>
                  <th className="w-8 py-2 px-2"></th>
                  <th className="w-20 py-2 px-2 font-mono">Key</th>
                  <th className="py-2 px-2 font-medium">Task Title</th>
                  <th className="py-2 px-2 font-medium">Project</th>
                  <th className="py-2 px-2 font-medium">Status</th>
                  <th className="py-2 px-2 font-medium">Priority</th>
                  <th className="py-2 px-2 font-medium">Assignee</th>
                  <th className="py-2 px-2 font-medium">Due Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {tasks
                  .filter((t) => {
                    if (taskTab === "mine") return t.assigneeId === currentUser.id;
                    if (taskTab === "in_progress") return t.status === "in_progress";
                    if (taskTab === "due_soon") return t.dueDate && t.status !== "completed";
                    if (taskTab === "completed") return t.status === "completed";
                    return true;
                  })
                  .filter((t) => {
                    if (!taskSearch.trim()) return true;
                    const q = taskSearch.trim().toLowerCase();
                    return t.title.toLowerCase().includes(q) || t.key.toLowerCase().includes(q);
                  }).length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-muted-foreground">
                      No matching tasks in dashboard task bar.
                    </td>
                  </tr>
                ) : (
                  tasks
                    .filter((t) => {
                      if (taskTab === "mine") return t.assigneeId === currentUser.id;
                      if (taskTab === "in_progress") return t.status === "in_progress";
                      if (taskTab === "due_soon") return t.dueDate && t.status !== "completed";
                      if (taskTab === "completed") return t.status === "completed";
                      return true;
                    })
                    .filter((t) => {
                      if (!taskSearch.trim()) return true;
                      const q = taskSearch.trim().toLowerCase();
                      return t.title.toLowerCase().includes(q) || t.key.toLowerCase().includes(q);
                    })
                    .slice(0, 8)
                    .map((t) => {
                      const proj = projects.find((p) => p.id === t.projectId);
                      const assignee = users.find((u) => u.id === t.assigneeId);
                      const isLate = isOverdue(t.dueDate, t.status);
                      return (
                        <tr
                          key={t.id}
                          onClick={() => openTask(t.id)}
                          className="group cursor-pointer transition-colors hover:bg-surface/80"
                        >
                          <td className="py-2 px-2" onClick={(e) => e.stopPropagation()}>
                            <Checkbox
                              checked={t.status === "completed"}
                              onCheckedChange={(v) => {
                                updateTask(t.id, { status: v ? "completed" : "todo" });
                              }}
                            />
                          </td>
                          <td className="py-2 px-2 font-mono text-[11px] text-muted-foreground">
                            {t.key}
                          </td>
                          <td className="py-2 px-2 font-medium text-foreground group-hover:text-brand transition-colors truncate max-w-[280px]">
                            {t.title}
                          </td>
                          <td className="py-2 px-2 text-muted-foreground truncate max-w-[120px]">
                            {proj?.name ?? "—"}
                          </td>
                          <td className="py-2 px-2">
                            <StatusBadge status={t.status} />
                          </td>
                          <td className="py-2 px-2">
                            <PriorityBadge priority={t.priority} />
                          </td>
                          <td className="py-2 px-2">
                            <div className="flex items-center gap-1.5">
                              <UserAvatar user={assignee} size="xs" />
                              <span className="text-muted-foreground truncate max-w-[90px]">
                                {assignee?.name ?? "Unassigned"}
                              </span>
                            </div>
                          </td>
                          <td className="py-2 px-2 whitespace-nowrap text-muted-foreground">
                            <span className={isLate ? "font-semibold text-danger" : ""}>
                              {formatShortDate(t.dueDate)}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Main Grid: Charts & Urgent Queue */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Sprint Velocity Chart */}
        <Card className="lg:col-span-2 border-border/80 bg-card shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-base font-semibold">
                Sprint Velocity & Task Activity
              </CardTitle>
              <CardDescription className="text-xs">
                Tasks completed vs created across this week
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild className="text-xs">
              <Link to="/reports">
                Full Analytics <ArrowUpRight className="size-3.5 ml-1" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-[230px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gradCompleted" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--primary)" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="var(--primary)" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <XAxis
                    dataKey="day"
                    stroke="var(--muted-foreground)"
                    fontSize={11}
                    tickLine={false}
                  />
                  <YAxis stroke="var(--muted-foreground)" fontSize={11} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--card)",
                      borderColor: "var(--border)",
                      borderRadius: "8px",
                      fontSize: "12px",
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="completed"
                    name="Completed"
                    stroke="var(--primary)"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#gradCompleted)"
                  />
                  <Area
                    type="monotone"
                    dataKey="created"
                    name="Created"
                    stroke="var(--warning)"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    fill="transparent"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Priority / Urgent Tasks Action Widget */}
        <Card className="border-border/80 bg-card shadow-xs flex flex-col">
          <CardHeader className="pb-3 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base font-semibold">Priority Focus</CardTitle>
              <CardDescription className="text-xs">
                High priority and urgent tickets
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild className="h-7 text-xs px-2">
              <Link to="/tasks">All ({tasks.length})</Link>
            </Button>
          </CardHeader>
          <CardContent className="flex-1 space-y-2.5 pt-1">
            {urgentTasks.length === 0 ? (
              <div className="flex h-40 flex-col items-center justify-center text-center text-xs text-muted-foreground">
                <CheckCircle2 className="size-8 text-success mb-2" />
                All high priority tasks are clear!
              </div>
            ) : (
              urgentTasks.map((t) => {
                const proj = projects.find((p) => p.id === t.projectId);
                const isLate = isOverdue(t.dueDate, t.status);
                return (
                  <div
                    key={t.id}
                    onClick={() => openTask(t.id)}
                    className="group flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border/70 bg-surface/60 p-2.5 transition-all hover:border-brand/40 hover:bg-surface"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        onClick={(e) => {
                          e.stopPropagation();
                          updateTask(t.id, {
                            status: t.status === "completed" ? "todo" : "completed",
                          });
                        }}
                      >
                        <Checkbox checked={t.status === "completed"} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-medium text-foreground truncate group-hover:text-brand transition-colors">
                            {t.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 text-[10px] text-muted-foreground mt-0.5">
                          <span className="font-mono">{t.key}</span>
                          <span>•</span>
                          <span>{proj?.name ?? "No Project"}</span>
                          {t.dueDate && (
                            <>
                              <span>•</span>
                              <span className={isLate ? "font-semibold text-danger" : ""}>
                                Due {formatShortDate(t.dueDate)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    <PriorityBadge priority={t.priority} />
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>

      {/* Secondary Grid: Project Roadmap & Recent Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Project Health & Progress */}
        <Card className="lg:col-span-2 border-border/80 bg-card shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base font-semibold">Active Projects Progress</CardTitle>
              <CardDescription className="text-xs">
                Milestone tracking and overall health
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild className="text-xs">
              <Link to="/projects">
                All Projects <ArrowUpRight className="size-3.5 ml-1" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {projectStatusData.map((p) => (
              <div
                key={p.id}
                className="space-y-2 rounded-xl border border-border/70 bg-surface/40 p-3.5 transition-all hover:bg-surface"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand text-xs font-bold">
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
                        {p.done} of {p.total} tasks completed ({p.percent}%)
                      </div>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${healthClasses(
                      p.health,
                    )}`}
                  >
                    <span className="size-1.5 rounded-full bg-current" />
                    {healthLabels[p.health]}
                  </span>
                </div>
                <ProgressBar value={p.percent} className="h-2" />
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Live Workspace Activity Feed */}
        <Card className="border-border/80 bg-card shadow-xs">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">Workspace Activity</CardTitle>
            <CardDescription className="text-xs">Real-time team updates & changes</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {activities.slice(0, 6).map((act) => {
              const actor = users.find((u) => u.id === act.actorId);
              return (
                <div key={act.id} className="flex items-start gap-3 text-xs">
                  <UserAvatar user={actor} size="sm" />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="text-foreground leading-snug">
                      <span className="font-semibold">{actor?.name ?? "User"}</span>{" "}
                      <span className="text-muted-foreground">{act.action}</span>{" "}
                      <span className="font-medium text-foreground truncate">{act.target}</span>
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
    </div>
  );
}

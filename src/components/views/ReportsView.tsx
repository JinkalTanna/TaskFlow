import { useMemo } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import {
  CheckCircle2,
  Clock,
  Download,
  ListChecks,
  PieChart as PieIcon,
  TrendingUp,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ProgressBar, UserAvatar } from "@/components/common/bits";
import { useApp } from "@/lib/store";
import { healthClasses, healthLabels, statusLabels } from "@/lib/format";
import { toast } from "sonner";

export function ReportsView() {
  const { tasks, projects, users } = useApp();

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === "completed").length;
  const totalHours = tasks.reduce((acc, t) => acc + (t.estimateHours || 0), 0);
  const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  // Status breakdown data
  const statusData = useMemo(() => {
    const counts = {
      backlog: 0,
      todo: 0,
      in_progress: 0,
      in_review: 0,
      completed: 0,
    };
    tasks.forEach((t) => {
      if (counts[t.status] !== undefined) counts[t.status]++;
    });

    return [
      { name: "Backlog", count: counts.backlog, color: "var(--color-chart-5)" },
      { name: "Todo", count: counts.todo, color: "var(--color-chart-4)" },
      { name: "In Progress", count: counts.in_progress, color: "var(--color-chart-1)" },
      { name: "In Review", count: counts.in_review, color: "var(--color-chart-2)" },
      { name: "Completed", count: counts.completed, color: "var(--color-chart-3)" },
    ];
  }, [tasks]);

  // Priority breakdown data
  const priorityData = useMemo(() => {
    const counts = { urgent: 0, high: 0, medium: 0, low: 0 };
    tasks.forEach((t) => {
      if (counts[t.priority] !== undefined) counts[t.priority]++;
    });

    return [
      { priority: "Urgent", count: counts.urgent, fill: "var(--color-danger)" },
      { priority: "High", count: counts.high, fill: "var(--color-warning)" },
      { priority: "Medium", count: counts.medium, fill: "var(--color-info)" },
      { priority: "Low", count: counts.low, fill: "var(--color-muted-foreground)" },
    ];
  }, [tasks]);

  // Assignee workload data
  const assigneeWorkload = useMemo(() => {
    return users.map((u) => {
      const uTasks = tasks.filter((t) => t.assigneeId === u.id);
      const done = uTasks.filter((t) => t.status === "completed").length;
      const hours = uTasks.reduce((acc, t) => acc + (t.estimateHours || 0), 0);
      return {
        name: u.name.split(" ")[0],
        total: uTasks.length,
        done,
        hours,
      };
    });
  }, [users, tasks]);

  const exportCSV = () => {
    const headers = "ID,Key,Title,Project,Status,Priority,Assignee,Due Date,Estimate Hours\n";
    const rows = tasks
      .map(
        (t) =>
          `"${t.id}","${t.key}","${t.title.replace(/"/g, '""')}","${t.projectId}","${t.status}","${t.priority}","${t.assigneeId || ""}","${t.dueDate || ""}","${t.estimateHours}"`,
      )
      .join("\n");
    const blob = new Blob([headers + rows], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `taskflow-report-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    toast.success("Exported report CSV");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Analytics & Reports</h1>
          <p className="text-xs text-muted-foreground">
            Sprint velocity, resource allocation, and project health metrics
          </p>
        </div>

        <Button variant="outline" size="sm" onClick={exportCSV} className="gap-1.5 h-9 text-xs">
          <Download className="size-4" /> Export CSV
        </Button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card className="border-border/80 bg-card p-4">
          <span className="text-xs font-medium text-muted-foreground">Completion Rate</span>
          <div className="mt-1 text-2xl font-bold">{completionRate}%</div>
          <span className="text-[11px] text-muted-foreground mt-1 block">
            {completedTasks} of {totalTasks} tasks closed
          </span>
        </Card>

        <Card className="border-border/80 bg-card p-4">
          <span className="text-xs font-medium text-muted-foreground">Estimated Workload</span>
          <div className="mt-1 text-2xl font-bold">{totalHours}h</div>
          <span className="text-[11px] text-muted-foreground mt-1 block">
            Total sprint capacity logged
          </span>
        </Card>

        <Card className="border-border/80 bg-card p-4">
          <span className="text-xs font-medium text-muted-foreground">Active Contributors</span>
          <div className="mt-1 text-2xl font-bold">{users.length}</div>
          <span className="text-[11px] text-muted-foreground mt-1 block">
            Across {projects.length} initiatives
          </span>
        </Card>

        <Card className="border-border/80 bg-card p-4">
          <span className="text-xs font-medium text-muted-foreground">Projects on Track</span>
          <div className="mt-1 text-2xl font-bold text-success">
            {projects.filter((p) => p.health === "on_track").length}/{projects.length}
          </div>
          <span className="text-[11px] text-muted-foreground mt-1 block">
            Healthy delivery status
          </span>
        </Card>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Status Distribution */}
        <Card className="border-border/80 bg-card shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Tasks by Status</CardTitle>
            <CardDescription className="text-xs">
              Current distribution across lifecycle stages
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statusData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <XAxis
                    dataKey="name"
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
                  <Bar dataKey="count" name="Tasks" radius={[4, 4, 0, 0]}>
                    {statusData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Priority Breakdown */}
        <Card className="border-border/80 bg-card shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Tasks by Priority</CardTitle>
            <CardDescription className="text-xs">
              Urgency and severity categorization
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={priorityData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <XAxis
                    dataKey="priority"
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
                  <Bar dataKey="count" name="Count" radius={[4, 4, 0, 0]}>
                    {priorityData.map((entry, index) => (
                      <Cell key={`cell-p-${index}`} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Team Workload Breakdown */}
      <Card className="border-border/80 bg-card shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-semibold">Team Workload Distribution</CardTitle>
          <CardDescription className="text-xs">
            Capacity and assigned issues per team member
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {assigneeWorkload.map((m) => {
              const pct = m.total > 0 ? Math.round((m.done / m.total) * 100) : 0;
              return (
                <div key={m.name} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">{m.name}</span>
                    <span className="text-muted-foreground">
                      {m.done}/{m.total} completed ({pct}%) • {m.hours} hours estimated
                    </span>
                  </div>
                  <ProgressBar value={pct} className="h-2" />
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

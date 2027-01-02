import { useState } from "react";
import { Link, useParams } from "@tanstack/react-router";
import { ArrowLeft, CheckCircle2, ListChecks, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { PriorityBadge, ProgressBar, StatusBadge, UserAvatar } from "@/components/common/bits";
import { EditProjectDialog } from "@/components/views/ProjectsView";
import { useApp } from "@/lib/store";
import {
  formatDate,
  formatShortDate,
  healthClasses,
  healthLabels,
  projectStatusLabels,
} from "@/lib/format";
import type { Project } from "@/data/types";

function Milestones({ project }: { project: Project }) {
  const { canEdit, addMilestone, toggleMilestone, removeMilestone } = useApp();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [adding, setAdding] = useState(false);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adding || !title.trim()) return;
    setAdding(true);
    const ok = await addMilestone(project.id, { title, ...(date ? { date } : {}) });
    setAdding(false);
    if (!ok) return;
    setTitle("");
    setDate("");
  };

  return (
    <div className="space-y-3">
      <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
        <CheckCircle2 className="size-4 text-success" /> Milestones (
        {project.milestones.filter((m) => m.done).length}/{project.milestones.length})
      </h2>

      <div className="space-y-2.5 rounded-xl border border-border bg-card p-4 shadow-xs">
        {project.milestones.length === 0 && (
          <p className="text-xs text-muted-foreground">No milestones yet.</p>
        )}
        {project.milestones.map((m) => (
          <div
            key={m.id}
            className="flex items-center gap-3 rounded-lg border border-border/60 p-2.5 text-xs"
          >
            <Checkbox
              id={`milestone-${m.id}`}
              checked={m.done}
              disabled={!canEdit}
              onCheckedChange={() => void toggleMilestone(project.id, m.id)}
            />
            <label htmlFor={`milestone-${m.id}`} className="flex-1 min-w-0 cursor-pointer">
              <span
                className={`block font-medium ${m.done ? "line-through text-muted-foreground" : "text-foreground"}`}
              >
                {m.title}
              </span>
              {m.date && (
                <span className="block text-[10px] text-muted-foreground">
                  {formatDate(m.date)}
                </span>
              )}
            </label>
            {canEdit && (
              <Button
                variant="ghost"
                size="icon"
                className="size-7 text-muted-foreground hover:text-danger"
                aria-label={`Delete milestone ${m.title}`}
                onClick={() => void removeMilestone(project.id, m.id)}
              >
                <Trash2 className="size-3.5" />
              </Button>
            )}
          </div>
        ))}

        {canEdit && (
          <form onSubmit={add} className="space-y-2 border-t border-border/60 pt-3">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="New milestone"
              aria-label="Milestone title"
              className="h-8 text-xs"
            />
            <div className="flex gap-2">
              <Input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                aria-label="Milestone date (optional)"
                className="h-8 text-xs"
              />
              <Button type="submit" size="sm" disabled={adding || !title.trim()}>
                Add
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

export function ProjectDetailView({ projectId }: { projectId?: string } = {}) {
  const { id: routeId } = useParams({ strict: false }) as { id?: string };
  const id = projectId ?? routeId;
  const { projects, tasks, users, canEdit, openTask, setNewTaskOpen, updateTask } = useApp();
  const [editing, setEditing] = useState(false);

  // The root layout shows a loader while hydrating, so a miss here is a real miss.
  const project = projects.find((p) => p.id === id);

  if (!project) {
    return (
      <div className="py-16 text-center">
        <h2 className="text-lg font-semibold">Project not found</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          It may have been deleted, or it belongs to another workspace.
        </p>
        <Button asChild className="mt-4">
          <Link to="/projects">Back to projects</Link>
        </Button>
      </div>
    );
  }

  const projTasks = tasks.filter((t) => t.projectId === project.id);
  const completedCount = projTasks.filter((t) => t.status === "completed").length;
  const percent = projTasks.length > 0 ? Math.round((completedCount / projTasks.length) * 100) : 0;
  const totalHours = projTasks.reduce((acc, t) => acc + (t.estimateHours || 0), 0);
  const members = users.filter((u) => project.memberIds.includes(u.id));

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="space-y-3">
        <Button
          variant="ghost"
          size="sm"
          asChild
          className="gap-1.5 text-xs -ml-2 text-muted-foreground"
        >
          <Link to="/projects">
            <ArrowLeft className="size-3.5" /> Back to Projects
          </Link>
        </Button>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-brand text-brand-foreground text-sm font-bold shadow-xs">
              {project.key}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-bold tracking-tight text-foreground">
                  {project.name}
                </h1>
                <span className="rounded-full border border-border px-2 py-0.5 text-xs font-medium text-muted-foreground">
                  {projectStatusLabels[project.status]}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${healthClasses(
                    project.health,
                  )}`}
                >
                  <span className="size-1.5 rounded-full bg-current" />
                  {healthLabels[project.health]}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">{project.description}</p>
            </div>
          </div>

          {canEdit && (
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setEditing(true)}
                className="gap-1.5 text-xs font-medium"
              >
                <Pencil className="size-4" /> Edit
              </Button>
              <Button
                onClick={() => setNewTaskOpen(true, { projectId: project.id })}
                className="gap-1.5 text-xs font-medium"
              >
                <Plus className="size-4" /> Add Task
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Overview Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="border-border/80 bg-card p-4">
          <span className="text-xs font-medium text-muted-foreground">Progress</span>
          <div className="mt-1 text-2xl font-bold">{percent}%</div>
          <div className="mt-2">
            <ProgressBar value={percent} className="h-1.5" />
          </div>
          <span className="text-[11px] text-muted-foreground mt-1.5 block">
            {completedCount} of {projTasks.length} tasks completed
          </span>
        </Card>

        <Card className="border-border/80 bg-card p-4">
          <span className="text-xs font-medium text-muted-foreground">Timeline</span>
          <div className="mt-1 text-sm font-semibold">
            {formatShortDate(project.startDate)} – {formatShortDate(project.dueDate)}
          </div>
          <span className="text-[11px] text-muted-foreground mt-2 block">
            Estimated workload: <strong className="text-foreground">{totalHours} hours</strong>
          </span>
        </Card>

        <Card className="border-border/80 bg-card p-4">
          <span className="text-xs font-medium text-muted-foreground">Team Members</span>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {members.map((u) => (
              <UserAvatar key={u.id} user={u} size="md" />
            ))}
          </div>
          <span className="text-[11px] text-muted-foreground mt-2 block">
            {members.length} contributor{members.length === 1 ? "" : "s"}
          </span>
        </Card>
      </div>

      {/* Main Grid: Tasks & Milestones */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Project Tasks */}
        <div className="lg:col-span-2 space-y-3">
          <h2 className="text-base font-semibold text-foreground flex items-center gap-2">
            <ListChecks className="size-4 text-brand" /> Project Tasks ({projTasks.length})
          </h2>

          <div className="space-y-2 rounded-xl border border-border bg-card p-3 shadow-xs">
            {projTasks.length === 0 ? (
              <div className="py-12 text-center text-xs text-muted-foreground">
                {canEdit
                  ? 'No tasks yet in this project. Click "Add Task" to get started!'
                  : "No tasks yet in this project."}
              </div>
            ) : (
              projTasks.map((t) => {
                const assignee = users.find((u) => u.id === t.assigneeId);
                return (
                  <div
                    key={t.id}
                    onClick={() => openTask(t.id)}
                    className="group flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border/70 bg-surface/50 p-2.5 transition-all hover:bg-surface hover:border-brand/40"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="flex" onClick={(e) => e.stopPropagation()}>
                        <Checkbox
                          aria-label={`Mark ${t.title} completed`}
                          checked={t.status === "completed"}
                          disabled={!canEdit}
                          onCheckedChange={(checked) =>
                            void updateTask(t.id, { status: checked ? "completed" : "todo" })
                          }
                        />
                      </span>
                      <button type="button" className="min-w-0 text-left">
                        <span className="text-xs font-medium text-foreground truncate group-hover:text-brand transition-colors block">
                          {t.title}
                        </span>
                        <span className="font-mono text-[10px] text-muted-foreground">{t.key}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <StatusBadge status={t.status} />
                      <PriorityBadge priority={t.priority} className="hidden sm:inline-flex" />
                      <UserAvatar user={assignee} size="xs" />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <Milestones key={project.id} project={project} />
      </div>

      {editing && <EditProjectDialog project={project} onClose={() => setEditing(false)} />}
    </div>
  );
}

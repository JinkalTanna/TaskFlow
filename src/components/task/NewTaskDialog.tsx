import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { ChevronDown, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { LabelPicker } from "@/components/task/LabelPicker";
import { useApp } from "@/lib/store";
import { priorityLabels, priorityOrder, statusLabels, statusOrder } from "@/lib/format";
import type { TaskPriority, TaskStatus } from "@/data/types";

export function NewTaskDialog() {
  const { newTaskOpen, setNewTaskOpen, canEdit } = useApp();
  return (
    <Dialog open={newTaskOpen && canEdit} onOpenChange={(open) => setNewTaskOpen(open)}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New task</DialogTitle>
          <DialogDescription>A title and a project are required.</DialogDescription>
        </DialogHeader>
        {/* Mounted per opening, so data refreshes never reset what is being typed. */}
        <NewTaskForm />
      </DialogContent>
    </Dialog>
  );
}

function NewTaskForm() {
  const { setNewTaskOpen, newTaskDefaults, projects, users, createTask, labels } = useApp();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [chosenProjectId, setProjectId] = useState(newTaskDefaults.projectId ?? "");
  const [status, setStatus] = useState<TaskStatus>(newTaskDefaults.status ?? "todo");
  const [priority, setPriority] = useState<TaskPriority>(newTaskDefaults.priority ?? "medium");
  const [assigneeId, setAssigneeId] = useState(newTaskDefaults.assigneeId ?? "unassigned");
  const [dueDate, setDueDate] = useState(newTaskDefaults.dueDate ?? "");
  const [startDate, setStartDate] = useState("");
  const [estimate, setEstimate] = useState("");
  const [taskLabels, setTaskLabels] = useState<string[]>([]);
  const [error, setError] = useState<{ field: "title" | "form"; message: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [advanced, setAdvanced] = useState(false);

  const projectId = projects.some((p) => p.id === chosenProjectId)
    ? chosenProjectId
    : ((projects.find((p) => p.status === "active") ?? projects[0])?.id ?? "");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    if (!title.trim()) return setError({ field: "title", message: "Task title is required." });
    if (!projectId) return setError({ field: "form", message: "Create a project first." });
    if (startDate && dueDate && dueDate < startDate) {
      return setError({ field: "form", message: "Due date can't be before the start date." });
    }
    if (Number(estimate) < 0) {
      return setError({ field: "form", message: "Estimate can't be negative." });
    }
    setError(null);
    setSaving(true);
    const created = await createTask({
      title: title.trim(),
      description,
      projectId,
      status,
      priority,
      assigneeId: assigneeId === "unassigned" ? null : assigneeId,
      dueDate: dueDate || null,
      startDate: startDate || null,
      estimateHours: Number(estimate) || 0,
      labels: taskLabels,
    });
    setSaving(false);
    if (!created) return;
    setNewTaskOpen(false);
    toast.success("Task created", { description: created.title });
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="task-title">Title</Label>
        <Input
          id="task-title"
          value={title}
          maxLength={500}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Build password reset flow"
          aria-invalid={error?.field === "title"}
          aria-describedby={error?.field === "title" ? "task-title-error" : undefined}
          autoFocus
        />
        {error?.field === "title" && (
          <p id="task-title-error" className="text-xs text-danger">
            {error.message}
          </p>
        )}
      </div>

      {projects.length === 0 && (
        <div className="rounded-md border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
          Every task belongs to a project, and this workspace has none yet.{" "}
          <Link
            to="/projects"
            onClick={() => setNewTaskOpen(false)}
            className="font-semibold text-brand hover:underline"
          >
            Create a project
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="task-project">Project</Label>
          <Select value={projectId} onValueChange={setProjectId} disabled={projects.length === 0}>
            <SelectTrigger id="task-project">
              <SelectValue placeholder="No projects" />
            </SelectTrigger>
            <SelectContent>
              {projects.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="task-assignee">Assignee</Label>
          <Select value={assigneeId} onValueChange={setAssigneeId}>
            <SelectTrigger id="task-assignee">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="unassigned">Unassigned</SelectItem>
              {users.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="task-status">Status</Label>
          <Select value={status} onValueChange={(v) => setStatus(v as TaskStatus)}>
            <SelectTrigger id="task-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {statusOrder.map((s) => (
                <SelectItem key={s} value={s}>
                  {statusLabels[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="task-priority">Priority</Label>
          <Select value={priority} onValueChange={(v) => setPriority(v as TaskPriority)}>
            <SelectTrigger id="task-priority">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {priorityOrder.map((p) => (
                <SelectItem key={p} value={p}>
                  {priorityLabels[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="task-due">Due date</Label>
          <Input
            id="task-due"
            type="date"
            value={dueDate}
            min={startDate || undefined}
            onChange={(e) => setDueDate(e.target.value)}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="task-label">Labels</Label>
        <LabelPicker id="task-label" value={taskLabels} options={labels} onChange={setTaskLabels} />
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="task-desc">Description</Label>
        <Textarea
          id="task-desc"
          rows={3}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Add context, acceptance criteria or links…"
        />
      </div>

      <Collapsible open={advanced} onOpenChange={setAdvanced}>
        <CollapsibleTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="gap-1 px-0 text-muted-foreground"
          >
            <ChevronDown
              className={
                advanced ? "size-4 rotate-180 transition-transform" : "size-4 transition-transform"
              }
              aria-hidden
            />
            Advanced options
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="grid grid-cols-1 gap-3 pt-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="task-start">Start date</Label>
            <Input
              id="task-start"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="task-estimate">Estimate (hours)</Label>
            <Input
              id="task-estimate"
              type="number"
              min={0}
              step={0.5}
              value={estimate}
              onChange={(e) => setEstimate(e.target.value)}
              placeholder="0"
            />
          </div>
        </CollapsibleContent>
      </Collapsible>

      {error?.field === "form" && (
        <p role="alert" className="text-xs text-danger">
          {error.message}
        </p>
      )}

      <DialogFooter className="gap-2">
        <Button type="button" variant="outline" onClick={() => setNewTaskOpen(false)}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving || projects.length === 0}>
          {saving && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {saving ? "Creating…" : "Create Task"}
        </Button>
      </DialogFooter>
    </form>
  );
}

import { useEffect, useState } from "react";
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
import { useApp } from "@/lib/store";
import { priorityLabels, priorityOrder, statusLabels, statusOrder } from "@/lib/format";
import type { TaskPriority, TaskStatus } from "@/data/types";

export function NewTaskDialog() {
  const {
    newTaskOpen,
    setNewTaskOpen,
    newTaskDefaults,
    projects,
    users,
    createTask,
    labels,
    tasks,
  } = useApp();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "p-1");
  const [status, setStatus] = useState<TaskStatus>("todo");
  const [priority, setPriority] = useState<TaskPriority>("medium");
  const [assigneeId, setAssigneeId] = useState<string>("unassigned");
  const [dueDate, setDueDate] = useState("");
  const [startDate, setStartDate] = useState("");
  const [estimate, setEstimate] = useState("");
  const [label, setLabel] = useState("none");
  const [recurrence, setRecurrence] = useState<"none" | "daily" | "weekly" | "monthly" | "custom">(
    "none",
  );
  const [dependsOn, setDependsOn] = useState("none");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [advanced, setAdvanced] = useState(false);

  useEffect(() => {
    if (newTaskOpen) {
      setTitle("");
      setDescription("");
      setProjectId(newTaskDefaults.projectId ?? projects[0]?.id ?? "p-1");
      setStatus(newTaskDefaults.status ?? "todo");
      setPriority(newTaskDefaults.priority ?? "medium");
      setAssigneeId(newTaskDefaults.assigneeId ?? "unassigned");
      setDueDate(newTaskDefaults.dueDate ?? "");
      setStartDate("");
      setEstimate("");
      setLabel("none");
      setRecurrence("none");
      setDependsOn("none");
      setError(null);
      setSaving(false);
      setAdvanced(false);
    }
  }, [newTaskOpen, newTaskDefaults, projects]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Task title is required.");
      return;
    }
    setError(null);
    const created = createTask({
      title: title.trim(),
      description,
      projectId: projectId || projects[0]?.id || "p-1",
      status,
      priority,
      assigneeId: assigneeId === "unassigned" ? null : assigneeId,
      dueDate: dueDate || null,
      startDate: startDate || null,
      estimateHours: Number(estimate) || 0,
      labels: label !== "none" ? [label] : [],
      recurrence,
    });
    setNewTaskOpen(false);
    toast.success("Task created", { description: created.title });
  };

  return (
    <Dialog open={newTaskOpen} onOpenChange={setNewTaskOpen}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New task</DialogTitle>
          <DialogDescription>
            Add a task to your workspace. Only a title is required.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="task-title">Title</Label>
            <Input
              id="task-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Build password reset flow"
              aria-invalid={!!error}
              aria-describedby={error ? "task-title-error" : undefined}
              autoFocus
            />
            {error && (
              <p id="task-title-error" className="text-xs text-danger">
                {error}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="task-project">Project</Label>
              <Select value={projectId} onValueChange={setProjectId}>
                <SelectTrigger id="task-project">
                  <SelectValue />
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
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-label">Label</Label>
              <Select value={label} onValueChange={setLabel}>
                <SelectTrigger id="task-label">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No label</SelectItem>
                  {labels.map((l) => (
                    <SelectItem key={l} value={l}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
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
                    advanced
                      ? "size-4 rotate-180 transition-transform"
                      : "size-4 transition-transform"
                  }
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
                  value={estimate}
                  onChange={(e) => setEstimate(e.target.value)}
                  placeholder="0"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="task-recurrence">Recurrence</Label>
                <Select
                  value={recurrence}
                  onValueChange={(v) => setRecurrence(v as typeof recurrence)}
                >
                  <SelectTrigger id="task-recurrence">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Does not repeat</SelectItem>
                    <SelectItem value="daily">Daily</SelectItem>
                    <SelectItem value="weekly">Weekly</SelectItem>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="custom">Custom…</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="task-depends">Blocked by</Label>
                <Select value={dependsOn} onValueChange={setDependsOn}>
                  <SelectTrigger id="task-depends">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">No dependency</SelectItem>
                    {tasks.slice(0, 12).map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Attachments</Label>
                <div className="rounded-md border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                  Drag files here or click to browse (connect storage later)
                </div>
              </div>
            </CollapsibleContent>
          </Collapsible>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setNewTaskOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {saving ? "Creating…" : "Create Task"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

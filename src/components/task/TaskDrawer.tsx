import { useState } from "react";
import {
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FolderKanban,
  MoreVertical,
  Plus,
  Send,
  Tag,
  Trash2,
  User as UserIcon,
  X,
} from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PriorityBadge, StatusBadge, UserAvatar } from "@/components/common/bits";
import { useApp } from "@/lib/store";
import { priorityOrder, statusOrder, formatDate, relativeTime } from "@/lib/format";
import type { TaskPriority, TaskStatus } from "@/data/types";
import { toast } from "sonner";

export function TaskDrawer() {
  const {
    openTaskId,
    openTask,
    tasks,
    projects,
    users,
    currentUser,
    labels: availableLabels,
    updateTask,
    deleteTask,
    duplicateTask,
    addComment,
    deleteComment,
    toggleSubtask,
    addSubtask,
    removeSubtask,
  } = useApp();

  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const [newCommentBody, setNewCommentBody] = useState("");
  const [isEditingTitle, setIsEditingTitle] = useState(false);

  const task = tasks.find((t) => t.id === openTaskId);
  const project = task ? projects.find((p) => p.id === task.projectId) : null;
  const assignee = task ? users.find((u) => u.id === task.assigneeId) : null;

  const completedSubtasks = task?.subtasks.filter((s) => s.done).length ?? 0;

  const handleAddSubtask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || !newSubtaskTitle.trim()) return;
    addSubtask(task.id, newSubtaskTitle.trim());
    setNewSubtaskTitle("");
    toast.success("Subtask added");
  };

  const handleAddComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!task || !newCommentBody.trim()) return;
    addComment(task.id, newCommentBody.trim());
    setNewCommentBody("");
    toast.success("Comment posted");
  };

  const toggleLabel = (label: string) => {
    if (!task) return;
    const current = task.labels || [];
    const next = current.includes(label) ? current.filter((l) => l !== label) : [...current, label];
    updateTask(task.id, { labels: next });
  };

  const copyTaskLink = () => {
    navigator.clipboard?.writeText(window.location.href);
    toast.success("Task link copied to clipboard");
  };

  return (
    <Sheet open={!!openTaskId && !!task} onOpenChange={(open) => !open && openTask(null)}>
      {task && (
        <SheetContent
          side="right"
          className="w-full sm:max-w-xl overflow-y-auto p-0 border-l border-border bg-background"
        >
          <div className="sticky top-0 z-20 flex items-center justify-between border-b border-border bg-background/95 backdrop-blur px-6 py-3.5">
            <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
              <span className="font-semibold text-foreground">{task.key}</span>
              <span>•</span>
              <span>{project?.name || "No Project"}</span>
            </div>

            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="icon"
                className="size-8 text-muted-foreground hover:text-foreground"
                onClick={copyTaskLink}
                title="Copy task link"
              >
                <Copy className="size-4" />
              </Button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="size-8">
                    <MoreVertical className="size-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuItem
                    onSelect={() => {
                      duplicateTask(task.id);
                      toast.success("Task duplicated");
                    }}
                  >
                    <Copy className="size-4 mr-2" /> Duplicate
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    className="text-danger focus:text-danger"
                    onSelect={() => {
                      deleteTask(task.id);
                      toast.info("Task deleted");
                    }}
                  >
                    <Trash2 className="size-4 mr-2" /> Delete task
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Button variant="ghost" size="icon" className="size-8" onClick={() => openTask(null)}>
                <X className="size-4" />
              </Button>
            </div>
          </div>

          <div className="px-6 py-5 space-y-6">
            {/* Title & Status Bar */}
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-4">
                <Input
                  value={task.title}
                  onChange={(e) => updateTask(task.id, { title: e.target.value })}
                  className="text-lg font-semibold border-transparent hover:border-border focus:border-ring bg-transparent px-2 -mx-2 h-auto py-1"
                  placeholder="Task title"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Select
                  value={task.status}
                  onValueChange={(val) => updateTask(task.id, { status: val as TaskStatus })}
                >
                  <SelectTrigger className="h-8 w-auto gap-2 border-border/60 bg-muted/30 px-2.5 text-xs font-medium">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {statusOrder.map((s) => (
                      <SelectItem key={s} value={s}>
                        <StatusBadge status={s} />
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={task.priority}
                  onValueChange={(val) => updateTask(task.id, { priority: val as TaskPriority })}
                >
                  <SelectTrigger className="h-8 w-auto gap-2 border-border/60 bg-muted/30 px-2.5 text-xs font-medium">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {priorityOrder.map((p) => (
                      <SelectItem key={p} value={p}>
                        <PriorityBadge priority={p} />
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Properties Grid */}
            <div className="grid grid-cols-2 gap-4 rounded-xl border border-border bg-card/60 p-4 text-xs">
              <div className="space-y-1.5">
                <span className="flex items-center gap-1.5 text-muted-foreground font-medium">
                  <FolderKanban className="size-3.5" /> Project
                </span>
                <Select
                  value={task.projectId}
                  onValueChange={(val) => updateTask(task.id, { projectId: val })}
                >
                  <SelectTrigger className="h-8 text-xs bg-background">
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
                <span className="flex items-center gap-1.5 text-muted-foreground font-medium">
                  <UserIcon className="size-3.5" /> Assignee
                </span>
                <Select
                  value={task.assigneeId ?? "unassigned"}
                  onValueChange={(val) =>
                    updateTask(task.id, { assigneeId: val === "unassigned" ? null : val })
                  }
                >
                  <SelectTrigger className="h-8 text-xs bg-background">
                    <div className="flex items-center gap-2">
                      <UserAvatar user={assignee} size="xs" />
                      <span className="truncate">{assignee ? assignee.name : "Unassigned"}</span>
                    </div>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unassigned">Unassigned</SelectItem>
                    {users.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        <div className="flex items-center gap-2">
                          <UserAvatar user={u} size="xs" />
                          <span>{u.name}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <span className="flex items-center gap-1.5 text-muted-foreground font-medium">
                  <CalendarIcon className="size-3.5" /> Due Date
                </span>
                <Input
                  type="date"
                  value={task.dueDate ?? ""}
                  onChange={(e) => updateTask(task.id, { dueDate: e.target.value || null })}
                  className="h-8 text-xs bg-background"
                />
              </div>

              <div className="space-y-1.5">
                <span className="flex items-center gap-1.5 text-muted-foreground font-medium">
                  <Clock className="size-3.5" /> Estimate (Hours)
                </span>
                <Input
                  type="number"
                  min="0"
                  step="0.5"
                  value={task.estimateHours || ""}
                  onChange={(e) =>
                    updateTask(task.id, { estimateHours: Number(e.target.value) || 0 })
                  }
                  className="h-8 text-xs bg-background"
                  placeholder="0"
                />
              </div>
            </div>

            {/* Labels */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Tag className="size-3.5" /> Labels
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {availableLabels.map((lbl) => {
                  const active = (task.labels || []).includes(lbl);
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => toggleLabel(lbl)}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs transition-colors ${
                        active
                          ? "bg-brand text-brand-foreground font-medium"
                          : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground"
                      }`}
                    >
                      {active && <Check className="size-3" />}
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Description */}
            <div className="space-y-2">
              <span className="text-xs font-semibold text-muted-foreground">Description</span>
              <Textarea
                value={task.description}
                onChange={(e) => updateTask(task.id, { description: e.target.value })}
                placeholder="Add detailed description, specs, acceptance criteria…"
                className="min-h-[110px] text-sm bg-card/40 resize-y leading-relaxed"
              />
            </div>

            {/* Subtasks Checklist */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
                  <CheckCircle2 className="size-3.5" /> Subtasks
                  {task.subtasks.length > 0 && (
                    <span className="text-[11px] font-normal text-muted-foreground">
                      ({completedSubtasks}/{task.subtasks.length})
                    </span>
                  )}
                </span>
              </div>

              {task.subtasks.length > 0 && (
                <div className="space-y-1.5 rounded-lg border border-border bg-card/40 p-2">
                  {task.subtasks.map((sub) => (
                    <div
                      key={sub.id}
                      className="group flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-muted/40 text-xs transition-colors"
                    >
                      <label className="flex items-center gap-2.5 flex-1 cursor-pointer">
                        <Checkbox
                          checked={sub.done}
                          onCheckedChange={() => toggleSubtask(task.id, sub.id)}
                        />
                        <span
                          className={
                            sub.done ? "line-through text-muted-foreground" : "text-foreground"
                          }
                        >
                          {sub.title}
                        </span>
                      </label>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-6 opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-danger"
                        onClick={() => removeSubtask(task.id, sub.id)}
                      >
                        <Trash2 className="size-3" />
                      </Button>
                    </div>
                  ))}
                </div>
              )}

              <form onSubmit={handleAddSubtask} className="flex gap-2">
                <Input
                  value={newSubtaskTitle}
                  onChange={(e) => setNewSubtaskTitle(e.target.value)}
                  placeholder="Add subtask and press Enter…"
                  className="h-8 text-xs"
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="secondary"
                  className="h-8 text-xs gap-1 px-3"
                >
                  <Plus className="size-3.5" /> Add
                </Button>
              </form>
            </div>

            {/* Comments & Activity */}
            <div className="space-y-3 pt-2">
              <span className="text-xs font-semibold text-muted-foreground">
                Comments & Activity
              </span>

              <div className="space-y-3">
                {task.comments.map((comment) => {
                  const author = users.find((u) => u.id === comment.authorId);
                  return (
                    <div
                      key={comment.id}
                      className="flex items-start gap-3 rounded-lg border border-border/70 bg-card p-3 text-xs"
                    >
                      <UserAvatar user={author} size="sm" />
                      <div className="flex-1 space-y-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">
                            {author?.name ?? "User"}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] text-muted-foreground">
                              {relativeTime(comment.createdAt)}
                            </span>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-5 text-muted-foreground hover:text-danger"
                              onClick={() => deleteComment(task.id, comment.id)}
                            >
                              <Trash2 className="size-3" />
                            </Button>
                          </div>
                        </div>
                        <p className="text-foreground/90 whitespace-pre-wrap leading-relaxed">
                          {comment.body}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleAddComment} className="flex gap-2 items-end pt-1">
                <Textarea
                  value={newCommentBody}
                  onChange={(e) => setNewCommentBody(e.target.value)}
                  placeholder="Write a comment or update…"
                  className="min-h-[64px] text-xs bg-card resize-none"
                />
                <Button type="submit" size="icon" className="size-9 shrink-0">
                  <Send className="size-4" />
                </Button>
              </form>
            </div>
          </div>
        </SheetContent>
      )}
    </Sheet>
  );
}

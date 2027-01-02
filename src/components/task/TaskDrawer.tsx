import { useEffect, useRef, useState } from "react";
import {
  Calendar as CalendarIcon,
  CheckCircle2,
  Clock,
  Copy,
  FolderKanban,
  Link2,
  MoreVertical,
  Plus,
  Send,
  Tag,
  Trash2,
  User as UserIcon,
  X,
} from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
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
import { ConfirmDialog, PriorityBadge, StatusBadge, UserAvatar } from "@/components/common/bits";
import { LabelPicker } from "@/components/task/LabelPicker";
import { useApp } from "@/lib/store";
import { priorityOrder, statusOrder, relativeTime } from "@/lib/format";
import type { Task, TaskPriority, TaskStatus } from "@/data/types";
import { toast } from "sonner";

export function TaskDrawer() {
  const { openTaskId, openTask, tasks, isHydrating, loadError } = useApp();
  const task = tasks.find((t) => t.id === openTaskId);
  const missing = Boolean(openTaskId) && !task && !isHydrating && !loadError;

  return (
    <Sheet open={Boolean(task) || missing} onOpenChange={(open) => !open && openTask(null)}>
      {task && (
        <SheetContent
          side="right"
          className="w-full sm:max-w-xl overflow-y-auto p-0 border-l border-border bg-background [&>button]:hidden"
        >
          {/* Keyed so drafts never carry over from one task to another. */}
          <TaskPanel key={task.id} task={task} />
        </SheetContent>
      )}
      {missing && (
        <SheetContent side="right" className="w-full sm:max-w-xl">
          <SheetTitle>Task not found</SheetTitle>
          <SheetDescription className="mt-2">
            This task doesn't exist, was deleted, or belongs to a workspace you aren't viewing.
          </SheetDescription>
          <Button variant="outline" className="mt-4" onClick={() => openTask(null)}>
            Close
          </Button>
        </SheetContent>
      )}
    </Sheet>
  );
}

/** Keeps typing local and saves once, on blur (or if the drawer closes mid-edit). */
function useDraft(value: string, commit: (next: string) => void) {
  const [draft, setDraft] = useState<string | null>(null);
  const draftRef = useRef<string | null>(null);
  const flushRef = useRef(() => {});

  flushRef.current = () => {
    const next = draftRef.current;
    if (next === null) return;
    draftRef.current = null;
    setDraft(null);
    if (next !== value) commit(next);
  };

  useEffect(() => () => flushRef.current(), []);

  return {
    value: draft ?? value,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      draftRef.current = e.target.value;
      setDraft(e.target.value);
    },
    onBlur: () => flushRef.current(),
  };
}

function TaskPanel({ task }: { task: Task }) {
  const {
    openTask,
    projects,
    users,
    currentUser,
    canEdit,
    isAdmin,
    labels,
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
  const [confirmDelete, setConfirmDelete] = useState(false);

  const project = projects.find((p) => p.id === task.projectId);
  const assignee = users.find((u) => u.id === task.assigneeId);
  const completedSubtasks = task.subtasks.filter((s) => s.done).length;

  const title = useDraft(task.title, (next) => {
    if (!next.trim()) return void toast.error("Task title can't be empty.");
    void updateTask(task.id, { title: next.trim() });
  });
  const description = useDraft(task.description, (next) => {
    void updateTask(task.id, { description: next });
  });
  const estimate = useDraft(task.estimateHours ? String(task.estimateHours) : "", (next) => {
    const hours = Number(next);
    if (!Number.isFinite(hours) || hours < 0) {
      return void toast.error("Estimate must be zero or more hours.");
    }
    if (hours !== task.estimateHours) void updateTask(task.id, { estimateHours: hours });
  });
  const startDate = useDraft(task.startDate ?? "", (next) => {
    if (next && task.dueDate && task.dueDate < next) {
      return void toast.error("Start date can't be after the due date.");
    }
    void updateTask(task.id, { startDate: next || null });
  });
  const dueDate = useDraft(task.dueDate ?? "", (next) => {
    if (next && task.startDate && next < task.startDate) {
      return void toast.error("Due date can't be before the start date.");
    }
    void updateTask(task.id, { dueDate: next || null });
  });

  const blurOnEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") e.currentTarget.blur();
  };

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    const draft = newSubtaskTitle.trim();
    if (!draft) return;
    setNewSubtaskTitle("");
    // Give the text back if the save fails.
    if (!(await addSubtask(task.id, draft))) setNewSubtaskTitle((current) => current || draft);
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const draft = newCommentBody.trim();
    if (!draft) return;
    setNewCommentBody("");
    if (!(await addComment(task.id, draft))) setNewCommentBody((current) => current || draft);
  };

  const copyTaskLink = async () => {
    const url = `${window.location.origin}/tasks?task=${task.id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Task link copied to clipboard");
    } catch {
      toast.error("Couldn't copy the link. Copy it manually:", { description: url });
    }
  };

  const duplicate = async () => {
    const copy = await duplicateTask(task.id);
    if (!copy) return;
    openTask(copy.id);
    toast.success("Task duplicated");
  };

  const remove = async () => {
    if (await deleteTask(task.id)) toast.success("Task deleted");
  };

  return (
    <>
      <SheetTitle className="sr-only">{task.title}</SheetTitle>
      <SheetDescription className="sr-only">Task details</SheetDescription>

      <div className="sticky top-0 z-20 flex items-center justify-between gap-2 border-b border-border bg-background/95 backdrop-blur px-6 py-3.5">
        <div className="flex min-w-0 items-center gap-2 text-xs font-mono text-muted-foreground">
          <span className="font-semibold text-foreground">{task.key}</span>
          <span aria-hidden>•</span>
          <span className="truncate">{project?.name || "No Project"}</span>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-muted-foreground hover:text-foreground"
            onClick={copyTaskLink}
            title="Copy task link"
            aria-label="Copy task link"
          >
            <Link2 className="size-4" aria-hidden />
          </Button>

          {canEdit && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="size-8" aria-label="Task actions">
                  <MoreVertical className="size-4" aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem onSelect={() => void duplicate()}>
                  <Copy className="size-4 mr-2" /> Duplicate
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-danger focus:text-danger"
                  onSelect={() => setConfirmDelete(true)}
                >
                  <Trash2 className="size-4 mr-2" /> Delete task
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            onClick={() => openTask(null)}
            aria-label="Close task"
          >
            <X className="size-4" aria-hidden />
          </Button>
        </div>
      </div>

      <div className="px-6 py-5 space-y-6">
        {!canEdit && (
          <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
            You have view-only access to this workspace.
          </p>
        )}

        {/* Title & Status Bar */}
        <div className="space-y-3">
          <Input
            {...title}
            onKeyDown={blurOnEnter}
            readOnly={!canEdit}
            maxLength={500}
            className="text-lg font-semibold border-transparent hover:border-border focus:border-ring bg-transparent px-2 -mx-2 h-auto py-1"
            placeholder="Task title"
            aria-label="Task title"
          />

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Select
              value={task.status}
              disabled={!canEdit}
              onValueChange={(val) => void updateTask(task.id, { status: val as TaskStatus })}
            >
              <SelectTrigger
                aria-label="Status"
                className="h-8 w-auto gap-2 border-border/60 bg-muted/30 px-2.5 text-xs font-medium"
              >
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
              disabled={!canEdit}
              onValueChange={(val) => void updateTask(task.id, { priority: val as TaskPriority })}
            >
              <SelectTrigger
                aria-label="Priority"
                className="h-8 w-auto gap-2 border-border/60 bg-muted/30 px-2.5 text-xs font-medium"
              >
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
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl border border-border bg-card/60 p-4 text-xs">
          <div className="space-y-1.5">
            <span className="flex items-center gap-1.5 text-muted-foreground font-medium">
              <FolderKanban className="size-3.5" aria-hidden /> Project
            </span>
            <Select
              value={task.projectId}
              disabled={!canEdit}
              onValueChange={(val) => void updateTask(task.id, { projectId: val })}
            >
              <SelectTrigger aria-label="Project" className="h-8 text-xs bg-background">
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
              <UserIcon className="size-3.5" aria-hidden /> Assignee
            </span>
            <Select
              value={task.assigneeId ?? "unassigned"}
              disabled={!canEdit}
              onValueChange={(val) =>
                void updateTask(task.id, { assigneeId: val === "unassigned" ? null : val })
              }
            >
              <SelectTrigger aria-label="Assignee" className="h-8 text-xs bg-background">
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

          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-muted-foreground font-medium">
              <CalendarIcon className="size-3.5" aria-hidden /> Start Date
            </span>
            <Input
              {...startDate}
              type="date"
              readOnly={!canEdit}
              className="h-8 text-xs bg-background"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-muted-foreground font-medium">
              <CalendarIcon className="size-3.5" aria-hidden /> Due Date
            </span>
            <Input
              {...dueDate}
              type="date"
              readOnly={!canEdit}
              className="h-8 text-xs bg-background"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-muted-foreground font-medium">
              <Clock className="size-3.5" aria-hidden /> Estimate (Hours)
            </span>
            <Input
              {...estimate}
              onKeyDown={blurOnEnter}
              type="number"
              min="0"
              step="0.5"
              readOnly={!canEdit}
              className="h-8 text-xs bg-background"
              placeholder="0"
            />
          </label>
        </div>

        {/* Labels */}
        <div className="space-y-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <Tag className="size-3.5" aria-hidden /> Labels
          </span>
          <LabelPicker
            id="drawer-new-label"
            value={task.labels}
            options={labels}
            disabled={!canEdit}
            onChange={(next) => void updateTask(task.id, { labels: next })}
          />
        </div>

        {/* Description */}
        <div className="space-y-2">
          <span className="text-xs font-semibold text-muted-foreground">Description</span>
          <Textarea
            {...description}
            readOnly={!canEdit}
            aria-label="Description"
            placeholder={canEdit ? "Add detailed description, specs, acceptance criteria…" : ""}
            className="min-h-[110px] text-sm bg-card/40 resize-y leading-relaxed"
          />
        </div>

        {/* Subtasks Checklist */}
        <div className="space-y-3">
          <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
            <CheckCircle2 className="size-3.5" aria-hidden /> Subtasks
            {task.subtasks.length > 0 && (
              <span className="text-[11px] font-normal text-muted-foreground">
                ({completedSubtasks}/{task.subtasks.length})
              </span>
            )}
          </span>

          {task.subtasks.length > 0 && (
            <div className="space-y-1.5 rounded-lg border border-border bg-card/40 p-2">
              {task.subtasks.map((sub) => (
                <div
                  key={sub.id}
                  className="group flex items-center justify-between gap-2 rounded-md px-2 py-1.5 hover:bg-muted/40 text-xs transition-colors"
                >
                  <label className="flex items-center gap-2.5 flex-1 min-w-0 cursor-pointer">
                    <Checkbox
                      checked={sub.done}
                      disabled={!canEdit}
                      onCheckedChange={() => void toggleSubtask(task.id, sub.id)}
                    />
                    <span
                      className={
                        sub.done ? "line-through text-muted-foreground" : "text-foreground"
                      }
                    >
                      {sub.title}
                    </span>
                  </label>
                  {canEdit && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-6 text-muted-foreground hover:text-danger transition-opacity focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
                      onClick={() => void removeSubtask(task.id, sub.id)}
                      aria-label={`Remove subtask ${sub.title}`}
                    >
                      <Trash2 className="size-3" aria-hidden />
                    </Button>
                  )}
                </div>
              ))}
            </div>
          )}

          {canEdit ? (
            <form onSubmit={handleAddSubtask} className="flex gap-2">
              <Input
                value={newSubtaskTitle}
                maxLength={500}
                onChange={(e) => setNewSubtaskTitle(e.target.value)}
                placeholder="Add subtask and press Enter…"
                aria-label="New subtask"
                className="h-8 text-xs"
              />
              <Button
                type="submit"
                size="sm"
                variant="secondary"
                className="h-8 text-xs gap-1 px-3"
              >
                <Plus className="size-3.5" aria-hidden /> Add
              </Button>
            </form>
          ) : (
            task.subtasks.length === 0 && (
              <p className="text-xs text-muted-foreground">No subtasks</p>
            )
          )}
        </div>

        {/* Comments */}
        <div className="space-y-3 pt-2">
          <span className="text-xs font-semibold text-muted-foreground">Comments</span>

          <div className="space-y-3">
            {task.comments.length === 0 && !canEdit && (
              <p className="text-xs text-muted-foreground">No comments</p>
            )}
            {task.comments.map((comment) => {
              const author = users.find((u) => u.id === comment.authorId);
              const canDelete = isAdmin || (canEdit && comment.authorId === currentUser.id);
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
                        {canDelete && (
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-5 text-muted-foreground hover:text-danger"
                            onClick={() => void deleteComment(task.id, comment.id)}
                            aria-label="Delete comment"
                          >
                            <Trash2 className="size-3" aria-hidden />
                          </Button>
                        )}
                      </div>
                    </div>
                    <p className="text-foreground/90 whitespace-pre-wrap break-words leading-relaxed">
                      {comment.body}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {canEdit && (
            <form onSubmit={handleAddComment} className="flex gap-2 items-end pt-1">
              <Textarea
                value={newCommentBody}
                maxLength={10000}
                onChange={(e) => setNewCommentBody(e.target.value)}
                placeholder="Write a comment or update…"
                aria-label="New comment"
                className="min-h-[64px] text-xs bg-card resize-none"
              />
              <Button
                type="submit"
                size="icon"
                className="size-9 shrink-0"
                aria-label="Post comment"
              >
                <Send className="size-4" aria-hidden />
              </Button>
            </form>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title="Delete this task?"
        description={`"${task.title}" and its subtasks and comments will be permanently deleted.`}
        onConfirm={() => void remove()}
      />
    </>
  );
}

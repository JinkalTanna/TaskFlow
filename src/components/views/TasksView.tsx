import { useEffect, useMemo, useState } from "react";
import {
  Calendar,
  CheckCircle2,
  ChevronDown,
  Columns3,
  List as ListIcon,
  MessageSquare,
  MoreHorizontal,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { useApp } from "@/lib/store";
import { priorityOrder, statusLabels, statusOrder, formatShortDate, isOverdue } from "@/lib/format";
import type { Task, TaskPriority, TaskStatus } from "@/data/types";
import { toast } from "sonner";

type ViewMode = "kanban" | "list";
type SortKey = "default" | "due" | "priority" | "updated";

const sorters: Record<Exclude<SortKey, "default">, (a: Task, b: Task) => number> = {
  // Tasks without a due date go last.
  due: (a, b) => (a.dueDate ?? "9999").localeCompare(b.dueDate ?? "9999"),
  priority: (a, b) => priorityOrder.indexOf(a.priority) - priorityOrder.indexOf(b.priority),
  updated: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
};

const plural = (n: number) => `${n} ${n === 1 ? "task" : "tasks"}`;

export function TasksView() {
  const {
    tasks,
    projects,
    users,
    currentUser,
    canEdit,
    openTask,
    setNewTaskOpen,
    updateTask,
    deleteTask,
    bulkUpdate,
    bulkDelete,
  } = useApp();

  const [viewMode, setViewMode] = useState<ViewMode>("kanban");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState<string>("all");
  const [selectedAssigneeId, setSelectedAssigneeId] = useState<string>("all");
  const [selectedPriority, setSelectedPriority] = useState<string>("all");
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [sortKey, setSortKey] = useState<SortKey>("default");
  const [activeTab, setActiveTab] = useState<string>("all");
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [pendingDelete, setPendingDelete] = useState<string[] | null>(null);
  const [dropStatus, setDropStatus] = useState<TaskStatus | null>(null);

  useEffect(() => {
    const taskId = new URLSearchParams(window.location.search).get("task");
    if (!taskId) return;
    openTask(taskId);
    // Drop the parameter so closing the task and reloading doesn't reopen it.
    window.history.replaceState(window.history.state, "", window.location.pathname);
  }, [openTask]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const result = tasks.filter((t) => {
      if (activeTab === "my-tasks" && t.assigneeId !== currentUser.id) return false;
      if (activeTab === "urgent" && t.priority !== "urgent" && t.priority !== "high") return false;
      if (selectedProjectId !== "all" && t.projectId !== selectedProjectId) return false;
      if (selectedAssigneeId !== "all") {
        const wanted = selectedAssigneeId === "unassigned" ? null : selectedAssigneeId;
        if (t.assigneeId !== wanted) return false;
      }
      if (selectedPriority !== "all" && t.priority !== selectedPriority) return false;
      if (selectedStatus !== "all" && t.status !== selectedStatus) return false;
      return (
        !q || [t.title, t.key, t.description, ...t.labels].some((s) => s.toLowerCase().includes(q))
      );
    });
    return sortKey === "default" ? result : result.sort(sorters[sortKey]);
  }, [
    tasks,
    activeTab,
    selectedProjectId,
    selectedAssigneeId,
    selectedPriority,
    selectedStatus,
    sortKey,
    searchQuery,
    currentUser.id,
  ]);

  // Bulk actions must only ever touch tasks the user can currently see.
  useEffect(() => {
    setSelectedTaskIds((prev) => {
      const next = prev.filter((id) => filteredTasks.some((t) => t.id === id));
      return next.length === prev.length ? prev : next;
    });
  }, [filteredTasks]);
  const selectedIds = selectedTaskIds.filter((id) => filteredTasks.some((t) => t.id === id));
  const allSelected = selectedIds.length > 0 && selectedIds.length === filteredTasks.length;

  const toggleSelectTask = (id: string) => {
    setSelectedTaskIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  };

  const selectAll = () => {
    setSelectedTaskIds(allSelected ? [] : filteredTasks.map((t) => t.id));
  };

  const handleBulkUpdate = async (patch: { status: TaskStatus } | { priority: TaskPriority }) => {
    const ids = selectedIds;
    setSelectedTaskIds([]);
    if (await bulkUpdate(ids, patch)) toast.success(`Updated ${plural(ids.length)}`);
  };

  const confirmDelete = async () => {
    const ids = pendingDelete ?? [];
    if (!ids.length) return;
    setSelectedTaskIds((prev) => prev.filter((id) => !ids.includes(id)));
    const [first] = ids;
    const ok = ids.length === 1 && first ? await deleteTask(first) : await bulkDelete(ids);
    if (ok) toast.success(`Deleted ${plural(ids.length)}`);
  };

  const handleDrop = (status: TaskStatus, e: React.DragEvent) => {
    e.preventDefault();
    setDropStatus(null);
    const id = e.dataTransfer.getData("text/plain");
    const task = tasks.find((t) => t.id === id);
    if (task && task.status !== status) void updateTask(id, { status });
  };

  const hasActiveFilters =
    selectedProjectId !== "all" ||
    selectedAssigneeId !== "all" ||
    selectedPriority !== "all" ||
    selectedStatus !== "all" ||
    searchQuery.trim() !== "";

  const resetFilters = () => {
    setSelectedProjectId("all");
    setSelectedAssigneeId("all");
    setSelectedPriority("all");
    setSelectedStatus("all");
    setSearchQuery("");
  };

  const pendingTitle =
    pendingDelete?.length === 1 ? tasks.find((t) => t.id === pendingDelete[0])?.title : undefined;

  const viewButton = (mode: ViewMode) =>
    `flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
      viewMode === mode
        ? "bg-muted text-foreground font-semibold shadow-xs"
        : "text-muted-foreground hover:text-foreground"
    }`;

  return (
    <div className="space-y-5">
      {/* Top Header & Action Controls */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Tasks</h1>
          <p className="text-xs text-muted-foreground">
            Manage, organize, and track issues across your workspace
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* View Mode Toggle */}
          <div className="flex items-center rounded-lg border border-border bg-card p-0.5">
            <button
              type="button"
              onClick={() => {
                setViewMode("kanban");
                setSelectedTaskIds([]);
              }}
              className={viewButton("kanban")}
              aria-pressed={viewMode === "kanban"}
              title="Kanban Board View"
            >
              <Columns3 className="size-3.5" aria-hidden /> Board
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={viewButton("list")}
              aria-pressed={viewMode === "list"}
              title="Table / List View"
            >
              <ListIcon className="size-3.5" aria-hidden /> List
            </button>
          </div>
        </div>
      </div>

      {/* Preset View Tabs */}
      <div className="flex items-center gap-1 border-b border-border overflow-x-auto pb-2 scroll-thin">
        {[
          { id: "all", label: `All Tasks (${tasks.length})` },
          { id: "my-tasks", label: "Assigned to Me" },
          { id: "urgent", label: "Urgent & High" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            aria-pressed={activeTab === tab.id}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
              activeTab === tab.id
                ? "bg-primary text-primary-foreground font-semibold"
                : "text-muted-foreground hover:bg-muted hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3 shadow-xs">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter tasks by keyword or label…"
            aria-label="Filter tasks"
            className="h-8 pl-8 text-xs bg-surface/50"
          />
        </div>

        <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
          <SelectTrigger
            aria-label="Filter by project"
            className="h-8 w-auto min-w-[130px] text-xs bg-surface/50"
          >
            <SelectValue placeholder="Project" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Projects</SelectItem>
            {projects.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={selectedStatus} onValueChange={setSelectedStatus}>
          <SelectTrigger
            aria-label="Filter by status"
            className="h-8 w-auto min-w-[120px] text-xs bg-surface/50"
          >
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            {statusOrder.map((s) => (
              <SelectItem key={s} value={s}>
                {statusLabels[s]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={selectedAssigneeId} onValueChange={setSelectedAssigneeId}>
          <SelectTrigger
            aria-label="Filter by assignee"
            className="h-8 w-auto min-w-[130px] text-xs bg-surface/50"
          >
            <SelectValue placeholder="Assignee" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Assignees</SelectItem>
            <SelectItem value="unassigned">Unassigned</SelectItem>
            {users.map((u) => (
              <SelectItem key={u.id} value={u.id}>
                {u.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={selectedPriority} onValueChange={setSelectedPriority}>
          <SelectTrigger
            aria-label="Filter by priority"
            className="h-8 w-auto min-w-[110px] text-xs bg-surface/50"
          >
            <SelectValue placeholder="Priority" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Priorities</SelectItem>
            {priorityOrder.map((p) => (
              <SelectItem key={p} value={p}>
                <PriorityBadge priority={p} />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={sortKey} onValueChange={(v) => setSortKey(v as SortKey)}>
          <SelectTrigger
            aria-label="Sort tasks"
            className="h-8 w-auto min-w-[130px] text-xs bg-surface/50"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="default">Sort: Default</SelectItem>
            <SelectItem value="due">Sort: Due date</SelectItem>
            <SelectItem value="priority">Sort: Priority</SelectItem>
            <SelectItem value="updated">Sort: Last updated</SelectItem>
          </SelectContent>
        </Select>

        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={resetFilters}
            className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5 mr-1" aria-hidden /> Clear
          </Button>
        )}
      </div>

      {/* Bulk Action Bar if items selected */}
      {canEdit && selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand/40 bg-brand/10 px-4 py-2.5 text-xs text-foreground shadow-sm animate-in fade-in">
          <div className="flex items-center gap-2 font-medium">
            <span className="grid size-5 place-items-center rounded-full bg-brand text-[11px] text-brand-foreground font-bold">
              {selectedIds.length}
            </span>
            <span>selected</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline" className="h-7 text-xs gap-1">
                  Change Status <ChevronDown className="size-3" aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                {statusOrder.map((s) => (
                  <DropdownMenuItem key={s} onSelect={() => void handleBulkUpdate({ status: s })}>
                    <StatusBadge status={s} />
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline" className="h-7 text-xs gap-1">
                  Change Priority <ChevronDown className="size-3" aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                {priorityOrder.map((p) => (
                  <DropdownMenuItem key={p} onSelect={() => void handleBulkUpdate({ priority: p })}>
                    <PriorityBadge priority={p} />
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              size="sm"
              variant="destructive"
              className="h-7 text-xs gap-1"
              onClick={() => setPendingDelete(selectedIds)}
            >
              <Trash2 className="size-3" aria-hidden /> Delete
            </Button>

            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-xs"
              onClick={() => setSelectedTaskIds([])}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Main Content: Kanban or List */}
      {viewMode === "kanban" ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 lg:grid-cols-5 items-start">
          {statusOrder.map((status) => {
            const colTasks = filteredTasks.filter((t) => t.status === status);
            return (
              <section
                key={status}
                aria-label={`${statusLabels[status]} column`}
                onDragOver={(e) => {
                  if (!canEdit) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  setDropStatus(status);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setDropStatus(null);
                  }
                }}
                onDrop={(e) => {
                  if (canEdit) handleDrop(status, e);
                }}
                className={`flex min-w-0 flex-col rounded-xl border p-3 md:min-h-[480px] ${
                  dropStatus === status
                    ? "border-brand bg-brand/10"
                    : "border-border/80 bg-surface/50"
                }`}
              >
                {/* Column Header */}
                <div className="flex items-center justify-between pb-3">
                  <div className="flex items-center gap-2">
                    <h2 className="text-xs font-semibold text-foreground">
                      {statusLabels[status]}
                    </h2>
                    <span className="grid size-5 place-items-center rounded-full bg-muted text-[10px] font-bold text-muted-foreground">
                      {colTasks.length}
                    </span>
                  </div>
                  {canEdit && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-6 text-muted-foreground hover:text-foreground"
                      onClick={() => setNewTaskOpen(true, { status })}
                      title={`Add task in ${statusLabels[status]}`}
                      aria-label={`Add task in ${statusLabels[status]}`}
                    >
                      <Plus className="size-3.5" aria-hidden />
                    </Button>
                  )}
                </div>

                {/* Task Cards Column */}
                <div className="space-y-2.5 flex-1">
                  {colTasks.length === 0 ? (
                    <div className="flex h-14 md:h-28 items-center justify-center rounded-lg border border-dashed border-border/70 text-center text-[11px] text-muted-foreground">
                      No tasks
                    </div>
                  ) : (
                    colTasks.map((task) => {
                      const assignee = users.find((u) => u.id === task.assigneeId);
                      const isLate = isOverdue(task.dueDate, task.status);
                      const subDone = task.subtasks.filter((s) => s.done).length;

                      return (
                        <div
                          key={task.id}
                          role="button"
                          tabIndex={0}
                          draggable={canEdit}
                          onDragStart={(e) => {
                            e.dataTransfer.setData("text/plain", task.id);
                            e.dataTransfer.effectAllowed = "move";
                          }}
                          onDragEnd={() => setDropStatus(null)}
                          onClick={() => openTask(task.id)}
                          onKeyDown={(e) => {
                            if (e.key !== "Enter" && e.key !== " ") return;
                            e.preventDefault();
                            openTask(task.id);
                          }}
                          className="group relative flex cursor-pointer flex-col gap-2.5 rounded-lg border border-border bg-card p-3 shadow-xs transition-all hover:border-brand/40 hover:shadow-md"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-[10px] font-medium text-muted-foreground">
                              {task.key}
                            </span>
                            <PriorityBadge priority={task.priority} />
                          </div>

                          <h3 className="text-xs font-medium text-foreground line-clamp-2 break-words group-hover:text-brand transition-colors">
                            {task.title}
                          </h3>

                          {task.labels.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {task.labels.map((lbl) => (
                                <span
                                  key={lbl}
                                  className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
                                >
                                  {lbl}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-border/60 pt-2 text-[10px] text-muted-foreground">
                            <div className="flex items-center gap-2">
                              <UserAvatar user={assignee} size="xs" />
                              {task.subtasks.length > 0 && (
                                <span className="flex items-center gap-0.5">
                                  <CheckCircle2 className="size-3" aria-hidden />
                                  {subDone}/{task.subtasks.length}
                                </span>
                              )}
                              {task.comments.length > 0 && (
                                <span className="flex items-center gap-0.5">
                                  <MessageSquare className="size-3" aria-hidden />
                                  {task.comments.length}
                                </span>
                              )}
                            </div>

                            {task.dueDate && (
                              <span
                                className={`flex items-center gap-1 ${
                                  isLate ? "font-semibold text-danger" : ""
                                }`}
                              >
                                <Calendar className="size-3" aria-hidden />
                                {formatShortDate(task.dueDate)}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        /* List / Table View */
        <div className="overflow-x-auto rounded-xl border border-border bg-card shadow-xs scroll-thin">
          <table className="w-full min-w-[880px] text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-muted-foreground">
              <tr>
                {canEdit && (
                  <th className="w-10 px-3 py-2.5">
                    <Checkbox
                      checked={allSelected}
                      onCheckedChange={selectAll}
                      aria-label="Select all visible tasks"
                    />
                  </th>
                )}
                <th className="w-24 px-3 py-2.5 font-medium">Key</th>
                <th className="px-3 py-2.5 font-medium">Title</th>
                <th className="px-3 py-2.5 font-medium">Project</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Priority</th>
                <th className="px-3 py-2.5 font-medium">Assignee</th>
                <th className="px-3 py-2.5 font-medium">Due Date</th>
                <th className="w-10 px-3 py-2.5">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filteredTasks.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-muted-foreground">
                    {tasks.length === 0 ? "No tasks yet." : "No matching tasks found."}
                  </td>
                </tr>
              ) : (
                filteredTasks.map((task) => {
                  const proj = projects.find((p) => p.id === task.projectId);
                  const assignee = users.find((u) => u.id === task.assigneeId);
                  const isLate = isOverdue(task.dueDate, task.status);
                  const isSelected = selectedIds.includes(task.id);

                  return (
                    <tr
                      key={task.id}
                      onClick={() => openTask(task.id)}
                      className={`cursor-pointer transition-colors hover:bg-muted/50 ${
                        isSelected ? "bg-brand/5" : ""
                      }`}
                    >
                      {canEdit && (
                        <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                          <Checkbox
                            checked={isSelected}
                            onCheckedChange={() => toggleSelectTask(task.id)}
                            aria-label={`Select ${task.title}`}
                          />
                        </td>
                      )}
                      <td className="px-3 py-2.5 font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                        {task.key}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-foreground">
                        <div className="flex items-center gap-2">
                          {/* The row click covers mouse users; this covers the keyboard. */}
                          <button type="button" className="truncate max-w-[320px] text-left">
                            {task.title}
                          </button>
                          {task.labels.map((l) => (
                            <span
                              key={l}
                              className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground"
                            >
                              {l}
                            </span>
                          ))}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground truncate max-w-[140px]">
                        {proj?.name ?? "—"}
                      </td>
                      <td className="px-3 py-2.5">
                        <StatusBadge status={task.status} />
                      </td>
                      <td className="px-3 py-2.5">
                        <PriorityBadge priority={task.priority} />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <UserAvatar user={assignee} size="xs" />
                          <span className="truncate max-w-[100px] text-muted-foreground">
                            {assignee?.name ?? "Unassigned"}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-muted-foreground whitespace-nowrap">
                        <span className={isLate ? "font-semibold text-danger" : ""}>
                          {formatShortDate(task.dueDate)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5" onClick={(e) => e.stopPropagation()}>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-7"
                              aria-label={`Actions for ${task.title}`}
                            >
                              <MoreHorizontal className="size-3.5" aria-hidden />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => openTask(task.id)}>
                              Open details
                            </DropdownMenuItem>
                            {canEdit && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-danger"
                                  onSelect={() => setPendingDelete([task.id])}
                                >
                                  Delete
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => !open && setPendingDelete(null)}
        title={
          pendingDelete?.length === 1
            ? "Delete this task?"
            : `Delete ${plural(pendingDelete?.length ?? 0)}?`
        }
        description={
          pendingTitle
            ? `"${pendingTitle}" will be permanently deleted.`
            : "The selected tasks will be permanently deleted."
        }
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}

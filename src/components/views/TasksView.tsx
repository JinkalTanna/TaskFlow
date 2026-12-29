import { useEffect, useMemo, useState } from "react";
import {
  ArrowUpDown,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Columns3,
  Filter,
  Layers,
  LayoutGrid,
  List as ListIcon,
  MessageSquare,
  MoreHorizontal,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  User,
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
import { PriorityBadge, StatusBadge, UserAvatar } from "@/components/common/bits";
import { useApp } from "@/lib/store";
import { priorityOrder, statusLabels, statusOrder, formatShortDate, isOverdue } from "@/lib/format";
import type { Task, TaskPriority, TaskStatus } from "@/data/types";
import { toast } from "sonner";

type ViewMode = "kanban" | "list" | "grouped";

export function TasksView() {
  const {
    tasks,
    projects,
    users,
    currentUser,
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
  const [activeTab, setActiveTab] = useState<string>("all");
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const taskId = new URLSearchParams(window.location.search).get("task");
    if (taskId) {
      openTask(taskId);
    }
  }, [openTask]);

  // Filter tasks based on search, project, assignee, priority, active tab
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      // Tab presets
      if (activeTab === "my-tasks" && t.assigneeId !== currentUser.id) return false;
      if (activeTab === "urgent" && t.priority !== "urgent" && t.priority !== "high") return false;
      if (activeTab === "in-progress" && t.status !== "in_progress") return false;
      if (activeTab === "completed" && t.status !== "completed") return false;

      // Project filter
      if (selectedProjectId !== "all" && t.projectId !== selectedProjectId) return false;

      // Assignee filter
      if (selectedAssigneeId !== "all") {
        if (selectedAssigneeId === "unassigned" && t.assigneeId !== null) return false;
        if (selectedAssigneeId !== "unassigned" && t.assigneeId !== selectedAssigneeId)
          return false;
      }

      // Priority filter
      if (selectedPriority !== "all" && t.priority !== selectedPriority) return false;

      // Status filter
      if (selectedStatus !== "all" && t.status !== selectedStatus) return false;

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = t.title.toLowerCase().includes(q);
        const matchKey = t.key.toLowerCase().includes(q);
        const matchDesc = t.description.toLowerCase().includes(q);
        const matchLabels = t.labels.some((l) => l.toLowerCase().includes(q));
        if (!matchTitle && !matchKey && !matchDesc && !matchLabels) return false;
      }

      return true;
    });
  }, [
    tasks,
    activeTab,
    selectedProjectId,
    selectedAssigneeId,
    selectedPriority,
    selectedStatus,
    searchQuery,
    currentUser.id,
  ]);

  const toggleSelectTask = (id: string) => {
    setSelectedTaskIds((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id],
    );
  };

  const selectAll = () => {
    if (selectedTaskIds.length === filteredTasks.length) {
      setSelectedTaskIds([]);
    } else {
      setSelectedTaskIds(filteredTasks.map((t) => t.id));
    }
  };

  const handleBulkStatusChange = (status: TaskStatus) => {
    bulkUpdate(selectedTaskIds, { status });
    toast.success(`Updated status for ${selectedTaskIds.length} tasks`);
    setSelectedTaskIds([]);
  };

  const handleBulkPriorityChange = (priority: TaskPriority) => {
    bulkUpdate(selectedTaskIds, { priority });
    toast.success(`Updated priority for ${selectedTaskIds.length} tasks`);
    setSelectedTaskIds([]);
  };

  const handleBulkDelete = () => {
    bulkDelete(selectedTaskIds);
    toast.info(`Deleted ${selectedTaskIds.length} tasks`);
    setSelectedTaskIds([]);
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
              onClick={() => setViewMode("kanban")}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                viewMode === "kanban"
                  ? "bg-muted text-foreground font-semibold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title="Kanban Board View"
            >
              <Columns3 className="size-3.5" /> Board
            </button>
            <button
              onClick={() => setViewMode("list")}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                viewMode === "list"
                  ? "bg-muted text-foreground font-semibold shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              title="Table / List View"
            >
              <ListIcon className="size-3.5" /> List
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
          { id: "in-progress", label: "In Progress" },
          { id: "completed", label: "Completed" },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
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
          <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter tasks by keyword or label…"
            className="h-8 pl-8 text-xs bg-surface/50"
          />
        </div>

        {/* Project Selector */}
        <Select value={selectedProjectId} onValueChange={setSelectedProjectId}>
          <SelectTrigger className="h-8 w-auto min-w-[130px] text-xs bg-surface/50">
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

        {/* Assignee Selector */}
        <Select value={selectedAssigneeId} onValueChange={setSelectedAssigneeId}>
          <SelectTrigger className="h-8 w-auto min-w-[130px] text-xs bg-surface/50">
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

        {/* Priority Selector */}
        <Select value={selectedPriority} onValueChange={setSelectedPriority}>
          <SelectTrigger className="h-8 w-auto min-w-[110px] text-xs bg-surface/50">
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

        {hasActiveFilters && (
          <Button
            variant="ghost"
            size="sm"
            onClick={resetFilters}
            className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
          >
            <X className="size-3.5 mr-1" /> Clear
          </Button>
        )}
      </div>

      {/* Bulk Action Bar if items selected */}
      {selectedTaskIds.length > 0 && (
        <div className="flex items-center justify-between rounded-xl border border-brand/40 bg-brand/10 px-4 py-2.5 text-xs text-foreground shadow-sm animate-in fade-in">
          <div className="flex items-center gap-2 font-medium">
            <span className="grid size-5 place-items-center rounded-full bg-brand text-[11px] text-brand-foreground font-bold">
              {selectedTaskIds.length}
            </span>
            <span>tasks selected</span>
          </div>

          <div className="flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline" className="h-7 text-xs gap-1">
                  Change Status <ChevronDown className="size-3" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                {statusOrder.map((s) => (
                  <DropdownMenuItem key={s} onSelect={() => handleBulkStatusChange(s)}>
                    <StatusBadge status={s} />
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" variant="outline" className="h-7 text-xs gap-1">
                  Change Priority <ChevronDown className="size-3" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent>
                {priorityOrder.map((p) => (
                  <DropdownMenuItem key={p} onSelect={() => handleBulkPriorityChange(p)}>
                    <PriorityBadge priority={p} />
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              size="sm"
              variant="destructive"
              className="h-7 text-xs gap-1"
              onClick={handleBulkDelete}
            >
              <Trash2 className="size-3" /> Delete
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
              <div
                key={status}
                className="flex flex-col rounded-xl border border-border/80 bg-surface/50 p-3 min-h-[480px]"
              >
                {/* Column Header */}
                <div className="flex items-center justify-between pb-3">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      {statusLabels[status]}
                    </span>
                    <span className="grid size-5 place-items-center rounded-full bg-muted text-[10px] font-bold text-muted-foreground">
                      {colTasks.length}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-6 text-muted-foreground hover:text-foreground"
                    onClick={() => setNewTaskOpen(true, { status })}
                    title={`Add task in ${statusLabels[status]}`}
                  >
                    <Plus className="size-3.5" />
                  </Button>
                </div>

                {/* Task Cards Column */}
                <div className="space-y-2.5 flex-1">
                  {colTasks.length === 0 ? (
                    <div className="flex h-28 flex-col items-center justify-center rounded-lg border border-dashed border-border/70 text-center text-[11px] text-muted-foreground">
                      No tasks
                    </div>
                  ) : (
                    colTasks.map((task) => {
                      const proj = projects.find((p) => p.id === task.projectId);
                      const assignee = users.find((u) => u.id === task.assigneeId);
                      const isLate = isOverdue(task.dueDate, task.status);
                      const subDone = task.subtasks.filter((s) => s.done).length;

                      return (
                        <div
                          key={task.id}
                          onClick={() => openTask(task.id)}
                          className="group relative flex cursor-pointer flex-col gap-2.5 rounded-lg border border-border bg-card p-3 shadow-xs transition-all hover:border-brand/40 hover:shadow-md"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-[10px] font-medium text-muted-foreground">
                              {task.key}
                            </span>
                            <PriorityBadge priority={task.priority} />
                          </div>

                          <h3 className="text-xs font-medium text-foreground line-clamp-2 group-hover:text-brand transition-colors">
                            {task.title}
                          </h3>

                          {task.labels && task.labels.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {task.labels.map((lbl) => (
                                <span
                                  key={lbl}
                                  className="rounded bg-muted px-1.5 py-0.5 text-[9px] font-medium text-muted-foreground"
                                >
                                  {lbl}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="flex items-center justify-between border-t border-border/60 pt-2 text-[10px] text-muted-foreground">
                            <div className="flex items-center gap-2">
                              <UserAvatar user={assignee} size="xs" />
                              {task.subtasks.length > 0 && (
                                <span className="flex items-center gap-0.5">
                                  <CheckCircle2 className="size-3 text-muted-foreground" />
                                  {subDone}/{task.subtasks.length}
                                </span>
                              )}
                              {task.comments.length > 0 && (
                                <span className="flex items-center gap-0.5">
                                  <MessageSquare className="size-3 text-muted-foreground" />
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
                                <Calendar className="size-3" />
                                {formatShortDate(task.dueDate)}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* List / Table View */
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border bg-muted/40 text-muted-foreground">
              <tr>
                <th className="w-10 px-3 py-2.5">
                  <Checkbox
                    checked={
                      selectedTaskIds.length > 0 && selectedTaskIds.length === filteredTasks.length
                    }
                    onCheckedChange={selectAll}
                  />
                </th>
                <th className="w-24 px-3 py-2.5 font-medium">Key</th>
                <th className="px-3 py-2.5 font-medium">Title</th>
                <th className="px-3 py-2.5 font-medium">Project</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Priority</th>
                <th className="px-3 py-2.5 font-medium">Assignee</th>
                <th className="px-3 py-2.5 font-medium">Due Date</th>
                <th className="w-10 px-3 py-2.5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filteredTasks.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-muted-foreground">
                    No matching tasks found.
                  </td>
                </tr>
              ) : (
                filteredTasks.map((task) => {
                  const proj = projects.find((p) => p.id === task.projectId);
                  const assignee = users.find((u) => u.id === task.assigneeId);
                  const isLate = isOverdue(task.dueDate, task.status);
                  const isSelected = selectedTaskIds.includes(task.id);

                  return (
                    <tr
                      key={task.id}
                      onClick={() => openTask(task.id)}
                      className={`cursor-pointer transition-colors hover:bg-muted/50 ${
                        isSelected ? "bg-brand/5" : ""
                      }`}
                    >
                      <td
                        className="px-3 py-2.5"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleSelectTask(task.id);
                        }}
                      >
                        <Checkbox checked={isSelected} />
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-muted-foreground">
                        {task.key}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-foreground">
                        <div className="flex items-center gap-2">
                          <span className="truncate max-w-[320px]">{task.title}</span>
                          {task.labels.map((l) => (
                            <span
                              key={l}
                              className="rounded bg-muted px-1.5 py-0.2 text-[9px] text-muted-foreground"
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
                            <Button variant="ghost" size="icon" className="size-7">
                              <MoreHorizontal className="size-3.5" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onSelect={() => openTask(task.id)}>
                              Open details
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-danger"
                              onSelect={() => {
                                deleteTask(task.id);
                                toast.info("Task deleted");
                              }}
                            >
                              Delete
                            </DropdownMenuItem>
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
    </div>
  );
}

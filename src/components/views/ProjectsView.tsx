import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { CheckCircle2, MoreVertical, Plus, Search } from "lucide-react";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AvatarStack, EmptyState, ProgressBar } from "@/components/common/bits";
import { useApp, type ProjectPatch } from "@/lib/store";
import {
  formatShortDate,
  healthClasses,
  healthLabels,
  toDateKey,
  projectStatusLabels,
} from "@/lib/format";
import type { Project, ProjectHealth, ProjectStatus } from "@/data/types";
import { toast } from "sonner";

type ProjectFormValues = {
  name: string;
  description: string;
  status: ProjectStatus;
  health: ProjectHealth;
  startDate: string;
  dueDate: string;
};

/** Short key from the whole name (initials, or the first letters of a single word). */
function deriveProjectKey(name: string, taken: string[]) {
  const words = name.toUpperCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  if (!words.length) return "";
  const base =
    words.length === 1
      ? (words[0] ?? "").slice(0, 4)
      : words
          .map((w) => w[0])
          .join("")
          .slice(0, 4);
  const used = new Set(taken.map((k) => k.toUpperCase()));
  let key = base;
  for (let n = 2; used.has(key); n += 1) key = `${base.slice(0, 5 - String(n).length)}${n}`;
  return key;
}

function datesInOrder({ startDate, dueDate }: ProjectFormValues) {
  if (startDate && dueDate && dueDate < startDate) {
    toast.error("The due date can't be before the start date.");
    return false;
  }
  return true;
}

function ProjectFields({
  values,
  onChange,
}: {
  values: ProjectFormValues;
  onChange: (patch: Partial<ProjectFormValues>) => void;
}) {
  return (
    <>
      <div className="space-y-1.5">
        <Label htmlFor="proj-desc">Description</Label>
        <Textarea
          id="proj-desc"
          value={values.description}
          onChange={(e) => onChange({ description: e.target.value })}
          placeholder="Brief objective of this initiative…"
          className="min-h-[80px]"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="proj-status">Status</Label>
          <Select
            value={values.status}
            onValueChange={(v) => onChange({ status: v as ProjectStatus })}
          >
            <SelectTrigger id="proj-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(projectStatusLabels).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="proj-health">Health</Label>
          <Select
            value={values.health}
            onValueChange={(v) => onChange({ health: v as ProjectHealth })}
          >
            <SelectTrigger id="proj-health">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(healthLabels).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="proj-start">Start date</Label>
          <Input
            id="proj-start"
            type="date"
            value={values.startDate}
            onChange={(e) => onChange({ startDate: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="proj-due">Due date</Label>
          <Input
            id="proj-due"
            type="date"
            value={values.dueDate}
            onChange={(e) => onChange({ dueDate: e.target.value })}
          />
        </div>
      </div>
    </>
  );
}

function CreateProjectDialog({ onClose }: { onClose: () => void }) {
  const { projects, createProject } = useApp();
  const [values, setValues] = useState<ProjectFormValues>(() => ({
    name: "",
    description: "",
    status: "active",
    health: "on_track",
    startDate: toDateKey(),
    dueDate: toDateKey(new Date(Date.now() + 30 * 86400000)),
  }));
  /** `null` until the user types their own key. */
  const [customKey, setCustomKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const key =
    customKey ??
    deriveProjectKey(
      values.name,
      projects.map((p) => p.key),
    );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !datesInOrder(values)) return;
    setSaving(true);
    const created = await createProject({ ...values, key });
    setSaving(false);
    if (!created) return;
    toast.success("Project created", { description: created.name });
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Create Project</DialogTitle>
          <DialogDescription>Start a new initiative and organize tasks under it.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-1.5">
              <Label htmlFor="proj-name">Project Name</Label>
              <Input
                id="proj-name"
                value={values.name}
                onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))}
                placeholder="e.g. Mobile App 2.0"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="proj-key">Key</Label>
              <Input
                id="proj-key"
                value={key}
                onChange={(e) =>
                  setCustomKey(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "") || null)
                }
                placeholder="APP"
                maxLength={5}
                required
              />
            </div>
          </div>
          <ProjectFields
            values={values}
            onChange={(patch) => setValues((v) => ({ ...v, ...patch }))}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              Create Project
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Mount only while editing, so the form starts from the current project. */
export function EditProjectDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const { updateProject } = useApp();
  const [initial] = useState<ProjectFormValues>(() => ({
    name: project.name,
    description: project.description,
    status: project.status,
    health: project.health,
    startDate: project.startDate,
    dueDate: project.dueDate,
  }));
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !datesInOrder(values)) return;
    const patch = Object.fromEntries(
      Object.entries(values).filter(([k, v]) => initial[k as keyof ProjectFormValues] !== v),
    ) as ProjectPatch;
    if (!Object.keys(patch).length) return onClose();
    setSaving(true);
    const ok = await updateProject(project.id, patch);
    setSaving(false);
    if (!ok) return;
    toast.success("Project updated");
    onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Project</DialogTitle>
          <DialogDescription>Update details for {project.key}.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="proj-name">Project Name</Label>
            <Input
              id="proj-name"
              value={values.name}
              onChange={(e) => setValues((v) => ({ ...v, name: e.target.value }))}
              required
            />
          </div>
          <ProjectFields
            values={values}
            onChange={(patch) => setValues((v) => ({ ...v, ...patch }))}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ProjectsView() {
  const navigate = useNavigate();
  const { projects, tasks, users, canEdit, updateProject, deleteProject } = useApp();
  const [filterHealth, setFilterHealth] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState<Project | null>(null);

  const filteredProjects = projects.filter((p) => {
    if (filterStatus !== "all" && p.status !== filterStatus) return false;
    if (filterHealth !== "all" && p.health !== filterHealth) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      if (!p.name.toLowerCase().includes(q) && !p.key.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const setStatus = async (project: Project, status: ProjectStatus) => {
    if (await updateProject(project.id, { status })) {
      toast.success(`${project.name} marked as ${projectStatusLabels[status]}`);
    }
  };

  const confirmDelete = async (project: Project) => {
    if (await deleteProject(project.id)) toast.success(`Project ${project.name} deleted`);
  };

  const deletingTaskCount = deleting ? tasks.filter((t) => t.projectId === deleting.id).length : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Projects</h1>
          <p className="text-xs text-muted-foreground">
            Manage your organization initiatives, timelines, and deliverables
          </p>
        </div>

        {canEdit && (
          <Button onClick={() => setCreating(true)} className="gap-1.5 text-xs font-medium h-9">
            <Plus className="size-4" /> New Project
          </Button>
        )}
      </div>

      {/* Filter toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3 shadow-xs">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects by name or key…"
            aria-label="Search projects"
            className="h-8 pl-8 text-xs bg-surface/50"
          />
        </div>

        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger
            aria-label="Filter by status"
            className="h-8 w-auto min-w-[130px] text-xs bg-surface/50"
          >
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            {Object.entries(projectStatusLabels).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={filterHealth} onValueChange={setFilterHealth}>
          <SelectTrigger
            aria-label="Filter by health"
            className="h-8 w-auto min-w-[130px] text-xs bg-surface/50"
          >
            <SelectValue placeholder="Health" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Health</SelectItem>
            {Object.entries(healthLabels).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Projects Grid */}
      {filteredProjects.length === 0 ? (
        <EmptyState
          title={projects.length ? "No projects match your filters" : "No projects yet"}
          description={
            projects.length
              ? "Try clearing your search or filters."
              : canEdit
                ? "Create your first project to start adding tasks."
                : "Projects created by your team will appear here."
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredProjects.map((p) => {
            const projTasks = tasks.filter((t) => t.projectId === p.id);
            const completedTasks = projTasks.filter((t) => t.status === "completed").length;
            const percent =
              projTasks.length > 0 ? Math.round((completedTasks / projTasks.length) * 100) : 0;
            const members = users.filter((u) => p.memberIds.includes(u.id));
            const open = () => void navigate({ to: "/projects/$id", params: { id: p.id } });

            return (
              <div
                key={p.id}
                onClick={open}
                className="group flex cursor-pointer flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-xs transition-all hover:border-brand/40 hover:shadow-md"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-[9rem] flex-1 items-center gap-2.5">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand text-xs font-bold">
                        {p.key}
                      </span>
                      <div className="min-w-0">
                        <h2 className="text-sm font-semibold text-foreground group-hover:text-brand transition-colors">
                          <Link
                            to="/projects/$id"
                            params={{ id: p.id }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {p.name}
                          </Link>
                        </h2>
                        <div className="flex flex-wrap items-center gap-2 mt-0.5">
                          <span className="text-[11px] text-muted-foreground">
                            {formatShortDate(p.startDate)} – {formatShortDate(p.dueDate)}
                          </span>
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                            {projectStatusLabels[p.status]}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${healthClasses(
                          p.health,
                        )}`}
                      >
                        <span className="size-1.5 rounded-full bg-current" />
                        {healthLabels[p.health]}
                      </span>

                      {canEdit && (
                        // Menu events bubble through the React tree even though it is portaled.
                        <div onClick={(e) => e.stopPropagation()}>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`Actions for ${p.name}`}
                                className="size-7 text-muted-foreground hover:text-foreground"
                              >
                                <MoreVertical className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onSelect={open}>View details</DropdownMenuItem>
                              <DropdownMenuItem onSelect={() => setEditing(p)}>
                                Edit project
                              </DropdownMenuItem>
                              {p.status !== "active" && (
                                <DropdownMenuItem onSelect={() => void setStatus(p, "active")}>
                                  Mark as active
                                </DropdownMenuItem>
                              )}
                              {p.status !== "completed" && (
                                <DropdownMenuItem onSelect={() => void setStatus(p, "completed")}>
                                  Mark as completed
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-danger focus:text-danger"
                                onSelect={() => setDeleting(p)}
                              >
                                Delete project
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      )}
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                    {p.description}
                  </p>
                </div>

                <div className="space-y-3 pt-4 mt-2 border-t border-border/60">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-muted-foreground font-medium">Progress</span>
                      <span className="font-semibold text-foreground">
                        {completedTasks}/{projTasks.length} tasks ({percent}%)
                      </span>
                    </div>
                    <ProgressBar value={percent} className="h-1.5" />
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-muted-foreground pt-1">
                    <AvatarStack users={members} max={3} />
                    <span className="flex items-center gap-1 font-medium text-foreground">
                      <CheckCircle2 className="size-3.5 text-success" />
                      {p.milestones.filter((m) => m.done).length}/{p.milestones.length} milestones
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {creating && <CreateProjectDialog onClose={() => setCreating(false)} />}
      {editing && <EditProjectDialog project={editing} onClose={() => setEditing(null)} />}

      <AlertDialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the project, its {deletingTaskCount} task
              {deletingTaskCount === 1 ? "" : "s"}, milestones and files. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-white hover:bg-danger/90"
              onClick={() => deleting && void confirmDelete(deleting)}
            >
              Delete project
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

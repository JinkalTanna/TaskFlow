import { useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  Calendar,
  CheckCircle2,
  Clock,
  FolderKanban,
  Layers,
  MoreVertical,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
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
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AvatarStack, ProgressBar, UserAvatar } from "@/components/common/bits";
import { useApp } from "@/lib/store";
import { formatShortDate, healthClasses, healthLabels } from "@/lib/format";
import type { Project, ProjectHealth, ProjectStatus } from "@/data/types";
import { toast } from "sonner";

export function ProjectsView() {
  const navigate = useNavigate();
  const { projects, tasks, users, currentUser, updateProject, deleteProject } = useApp();
  const [filterHealth, setFilterHealth] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [newDialogOpen, setNewDialogOpen] = useState(false);

  // New project form state
  const [newName, setNewName] = useState("");
  const [newKey, setNewKey] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newHealth, setNewHealth] = useState<ProjectHealth>("on_track");

  const filteredProjects = projects.filter((p) => {
    if (filterStatus !== "all" && p.status !== filterStatus) return false;
    if (filterHealth !== "all" && p.health !== filterHealth) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      if (!p.name.toLowerCase().includes(q) && !p.key.toLowerCase().includes(q)) return false;
    }
    return true;
  });

  const handleCreateProject = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || !newKey.trim()) return;

    const newProj: Project = {
      id: crypto.randomUUID(),
      key: newKey.trim().toUpperCase(),
      name: newName.trim(),
      description: newDesc.trim(),
      status: "active",
      health: newHealth,
      ownerId: currentUser.id,
      memberIds: [currentUser.id],
      startDate: new Date().toISOString().split("T")[0] ?? "",
      dueDate: new Date(Date.now() + 30 * 86400000).toISOString().split("T")[0] ?? "",
      milestones: [
        { id: `m-${Date.now()}-1`, title: "Architecture & Specs", date: "", done: false },
        { id: `m-${Date.now()}-2`, title: "Beta Release", date: "", done: false },
      ],
    };

    updateProject(newProj.id, newProj);
    toast.success("Project created", { description: newProj.name });
    setNewDialogOpen(false);
    setNewName("");
    setNewKey("");
    setNewDesc("");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Projects</h1>
          <p className="text-xs text-muted-foreground">
            Manage your organization initiatives, timelines, and deliverables
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Dialog open={newDialogOpen} onOpenChange={setNewDialogOpen}>
            <DialogTrigger asChild>
              <Button className="gap-1.5 text-xs font-medium h-9">
                <Plus className="size-4" /> New Project
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Create Project</DialogTitle>
                <DialogDescription>
                  Start a new initiative and organize tasks under it.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateProject} className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2 space-y-1.5">
                    <Label htmlFor="proj-name">Project Name</Label>
                    <Input
                      id="proj-name"
                      value={newName}
                      onChange={(e) => {
                        setNewName(e.target.value);
                        if (!newKey) {
                          setNewKey(
                            e.target.value
                              .split(" ")
                              .map((w) => w[0])
                              .join("")
                              .toUpperCase()
                              .slice(0, 4),
                          );
                        }
                      }}
                      placeholder="e.g. Mobile App 2.0"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="proj-key">Key</Label>
                    <Input
                      id="proj-key"
                      value={newKey}
                      onChange={(e) => setNewKey(e.target.value.toUpperCase())}
                      placeholder="APP"
                      maxLength={5}
                      required
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="proj-desc">Description</Label>
                  <Textarea
                    id="proj-desc"
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    placeholder="Brief objective of this initiative…"
                    className="min-h-[80px]"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Health Status</Label>
                  <Select value={newHealth} onValueChange={(v) => setNewHealth(v as ProjectHealth)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="on_track">On Track</SelectItem>
                      <SelectItem value="at_risk">At Risk</SelectItem>
                      <SelectItem value="off_track">Off Track</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <DialogFooter>
                  <Button type="button" variant="outline" onClick={() => setNewDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button type="submit">Create Project</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Filter toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3 shadow-xs">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects by name or key…"
            className="h-8 pl-8 text-xs bg-surface/50"
          />
        </div>

        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="h-8 w-auto min-w-[130px] text-xs bg-surface/50">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            <SelectItem value="active">Ongoing / Active</SelectItem>
            <SelectItem value="planning">Planning</SelectItem>
            <SelectItem value="completed">Completed</SelectItem>
            <SelectItem value="on_hold">On Hold</SelectItem>
          </SelectContent>
        </Select>

        <Select value={filterHealth} onValueChange={setFilterHealth}>
          <SelectTrigger className="h-8 w-auto min-w-[130px] text-xs bg-surface/50">
            <SelectValue placeholder="Health" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Health</SelectItem>
            <SelectItem value="on_track">On Track</SelectItem>
            <SelectItem value="at_risk">At Risk</SelectItem>
            <SelectItem value="off_track">Off Track</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Projects Grid */}
      {filteredProjects.length === 0 ? (
        <div className="py-16 text-center rounded-xl border border-dashed border-border bg-card">
          <p className="text-sm font-medium text-foreground">
            No projects match the selected filter
          </p>
          <p className="text-xs text-muted-foreground mt-1">
            Try clearing your filters or creating a new project.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredProjects.map((p) => {
            const projTasks = tasks.filter((t) => t.projectId === p.id);
            const completedTasks = projTasks.filter((t) => t.status === "completed").length;
            const percent =
              projTasks.length > 0 ? Math.round((completedTasks / projTasks.length) * 100) : 0;
            const members = users.filter((u) => p.memberIds.includes(u.id));

            return (
              <div
                key={p.id}
                onClick={() => navigate({ to: "/projects/$id", params: { id: p.id } })}
                className="group flex cursor-pointer flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-xs transition-all hover:border-brand/40 hover:shadow-md"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand text-xs font-bold">
                        {p.key}
                      </span>
                      <div>
                        <h2 className="text-sm font-semibold text-foreground group-hover:text-brand transition-colors">
                          {p.name}
                        </h2>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-[11px] text-muted-foreground">
                            {p.startDate ? formatShortDate(p.startDate) : ""} –{" "}
                            {p.dueDate ? formatShortDate(p.dueDate) : ""}
                          </span>
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground capitalize">
                            {p.status.replace("_", " ")}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${healthClasses(
                          p.health,
                        )}`}
                      >
                        <span className="size-1.5 rounded-full bg-current" />
                        {healthLabels[p.health]}
                      </span>

                      <DropdownMenu>
                        <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-7 text-muted-foreground hover:text-foreground"
                          >
                            <MoreVertical className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onSelect={() => navigate({ to: "/projects/$id", params: { id: p.id } })}
                          >
                            View Details
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() => {
                              updateProject(p.id, { status: "active" });
                              toast.success(`Project ${p.name} set to Ongoing/Active`);
                            }}
                          >
                            Mark as Ongoing / Active
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onSelect={() => {
                              updateProject(p.id, { status: "completed" });
                              toast.success(`Project ${p.name} marked as Completed`);
                            }}
                          >
                            Mark as Completed
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-danger focus:text-danger"
                            onSelect={() => {
                              deleteProject(p.id);
                              toast.success(`Project ${p.name} deleted`);
                            }}
                          >
                            Delete Project
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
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
    </div>
  );
}

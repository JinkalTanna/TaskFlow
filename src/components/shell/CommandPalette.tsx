import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Bell,
  Calendar,
  FileText,
  FolderKanban,
  ListChecks,
  Moon,
  PieChart,
  Plus,
  Building2,
  MessageSquare,
  UserRound,
} from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { useApp } from "@/lib/store";
import { StatusBadge } from "@/components/common/bits";

export function CommandPalette() {
  const navigate = useNavigate();
  const {
    paletteOpen,
    setPaletteOpen,
    tasks,
    projects,
    users,
    files,
    setNewTaskOpen,
    openTask,
    theme,
    setTheme,
    workspaces,
    workspaceId,
    setWorkspaceId,
  } = useApp();
  const [query, setQuery] = useState("");

  const q = query.trim().toLowerCase();
  const match = (s: string) => (q ? s.toLowerCase().includes(q) : false);

  const taskHits = q ? tasks.filter((t) => match(t.title) || match(t.key)).slice(0, 6) : [];
  const projectHits = q ? projects.filter((p) => match(p.name) || match(p.key)).slice(0, 4) : [];
  const peopleHits = q ? users.filter((u) => match(u.name) || match(u.email)).slice(0, 4) : [];
  const fileHits = q ? files.filter((f) => match(f.name)).slice(0, 4) : [];
  const commentHits = q
    ? tasks
        .flatMap((t) =>
          t.comments.filter((c) => match(c.body)).map((c) => ({ task: t, comment: c })),
        )
        .slice(0, 3)
    : [];

  const run = (fn: () => void) => {
    setPaletteOpen(false);
    setQuery("");
    fn();
  };

  return (
    <CommandDialog open={paletteOpen} onOpenChange={setPaletteOpen}>
      <CommandInput
        placeholder="Search tasks, projects, people, files… or type a command"
        value={query}
        onValueChange={setQuery}
      />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>

        {taskHits.length > 0 && (
          <CommandGroup heading={`Tasks (${taskHits.length})`}>
            {taskHits.map((t) => (
              <CommandItem key={t.id} value={t.id} onSelect={() => run(() => openTask(t.id))}>
                <ListChecks className="size-4" />
                <span className="min-w-0 flex-1 truncate">{t.title}</span>
                <StatusBadge status={t.status} />
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {projectHits.length > 0 && (
          <CommandGroup heading={`Projects (${projectHits.length})`}>
            {projectHits.map((p) => (
              <CommandItem
                key={p.id}
                value={p.id}
                onSelect={() => run(() => navigate({ to: "/projects/$id", params: { id: p.id } }))}
              >
                <FolderKanban className="size-4" />
                <span className="min-w-0 flex-1 truncate">{p.name}</span>
                <span className="text-xs text-muted-foreground">{p.key}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {peopleHits.length > 0 && (
          <CommandGroup heading={`People (${peopleHits.length})`}>
            {peopleHits.map((u) => (
              <CommandItem
                key={u.id}
                value={u.id}
                onSelect={() => run(() => navigate({ to: "/team" }))}
              >
                <UserRound className="size-4" />
                <span className="min-w-0 flex-1 truncate">{u.name}</span>
                <span className="text-xs text-muted-foreground">{u.role}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {fileHits.length > 0 && (
          <CommandGroup heading={`Files (${fileHits.length})`}>
            {fileHits.map((f) => (
              <CommandItem
                key={f.id}
                value={f.id}
                onSelect={() => run(() => navigate({ to: "/files" }))}
              >
                <FileText className="size-4" />
                <span className="min-w-0 flex-1 truncate">{f.name}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        {commentHits.length > 0 && (
          <CommandGroup heading={`Comments (${commentHits.length})`}>
            {commentHits.map(({ task, comment }) => (
              <CommandItem
                key={comment.id}
                value={comment.id}
                onSelect={() => run(() => openTask(task.id))}
              >
                <MessageSquare className="size-4" />
                <span className="min-w-0 flex-1 truncate">{comment.body}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        <CommandSeparator />
        <CommandGroup heading="Actions">
          <CommandItem value="create-task" onSelect={() => run(() => setNewTaskOpen(true))}>
            <Plus className="size-4" /> Create task
          </CommandItem>
          <CommandItem
            value="create-project"
            onSelect={() => run(() => navigate({ to: "/projects" }))}
          >
            <FolderKanban className="size-4" /> Create project
          </CommandItem>
          <CommandItem value="open-tasks" onSelect={() => run(() => navigate({ to: "/tasks" }))}>
            <ListChecks className="size-4" /> Open tasks
          </CommandItem>
          <CommandItem
            value="open-calendar"
            onSelect={() => run(() => navigate({ to: "/calendar" }))}
          >
            <Calendar className="size-4" /> Open calendar
          </CommandItem>
          <CommandItem
            value="open-reports"
            onSelect={() => run(() => navigate({ to: "/reports" }))}
          >
            <PieChart className="size-4" /> Open reports
          </CommandItem>
          <CommandItem
            value="open-notifications"
            onSelect={() => run(() => navigate({ to: "/notifications" }))}
          >
            <Bell className="size-4" /> Notifications
          </CommandItem>
          <CommandItem
            value="toggle-theme"
            onSelect={() => run(() => setTheme(theme === "dark" ? "light" : "dark"))}
          >
            <Moon className="size-4" /> Toggle theme
          </CommandItem>
          <CommandItem
            value="switch-workspace"
            onSelect={() =>
              run(() =>
                setWorkspaceId(workspaces.find((w) => w.id !== workspaceId)?.id ?? workspaceId),
              )
            }
          >
            <Building2 className="size-4" /> Switch workspace
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}

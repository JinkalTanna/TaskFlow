import { useEffect, useState } from "react";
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
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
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
    canEdit,
    setNewTaskOpen,
    openTask,
    theme,
    setTheme,
    workspaces,
    workspaceId,
    setWorkspaceId,
  } = useApp();
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!paletteOpen) setQuery("");
  }, [paletteOpen]);

  const q = query.trim().toLowerCase();
  const match = (s: string) => s.toLowerCase().includes(q);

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
    fn();
  };

  const actions = [
    ...(canEdit ? [{ label: "Create task", icon: Plus, run: () => setNewTaskOpen(true) }] : []),
    {
      label: "Open projects",
      icon: FolderKanban,
      run: () => void navigate({ to: "/projects" }),
    },
    { label: "Open tasks", icon: ListChecks, run: () => void navigate({ to: "/tasks" }) },
    { label: "Open calendar", icon: Calendar, run: () => void navigate({ to: "/calendar" }) },
    { label: "Open reports", icon: PieChart, run: () => void navigate({ to: "/reports" }) },
    {
      label: "Open notifications",
      icon: Bell,
      run: () => void navigate({ to: "/notifications" }),
    },
    {
      label: "Toggle theme",
      icon: Moon,
      run: () => setTheme(theme === "dark" ? "light" : "dark"),
    },
    ...workspaces
      .filter((w) => w.id !== workspaceId)
      .map((w) => ({
        label: `Switch to workspace: ${w.name}`,
        icon: Building2,
        run: () => setWorkspaceId(w.id),
      })),
  ].filter((a) => !q || match(a.label));

  return (
    <Dialog open={paletteOpen} onOpenChange={setPaletteOpen}>
      <DialogContent className="overflow-hidden p-0" aria-describedby={undefined}>
        <DialogTitle className="sr-only">Search and commands</DialogTitle>
        {/* Results are filtered above; cmdk's own filter would match against item ids. */}
        <Command
          shouldFilter={false}
          className="[&_[cmdk-input-wrapper]]:pr-10 [&_[cmdk-input]]:h-12 [&_[cmdk-item]]:py-3"
        >
          <CommandInput
            placeholder="Search tasks, projects, people, files… or type a command"
            value={query}
            onValueChange={setQuery}
          />
          <CommandList>
            <CommandEmpty>No results found.</CommandEmpty>

            {taskHits.length > 0 && (
              <CommandGroup heading="Tasks">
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
              <CommandGroup heading="Projects">
                {projectHits.map((p) => (
                  <CommandItem
                    key={p.id}
                    value={p.id}
                    onSelect={() =>
                      run(() => void navigate({ to: "/projects/$id", params: { id: p.id } }))
                    }
                  >
                    <FolderKanban className="size-4" />
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    <span className="text-xs text-muted-foreground">{p.key}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            {peopleHits.length > 0 && (
              <CommandGroup heading="People">
                {peopleHits.map((u) => (
                  <CommandItem
                    key={u.id}
                    value={u.id}
                    onSelect={() => run(() => void navigate({ to: "/team" }))}
                  >
                    <UserRound className="size-4" />
                    <span className="min-w-0 flex-1 truncate">{u.name}</span>
                    <span className="text-xs text-muted-foreground">{u.role}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            {fileHits.length > 0 && (
              <CommandGroup heading="Files">
                {fileHits.map((f) => (
                  <CommandItem
                    key={f.id}
                    value={f.id}
                    onSelect={() => run(() => void navigate({ to: "/files" }))}
                  >
                    <FileText className="size-4" />
                    <span className="min-w-0 flex-1 truncate">{f.name}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}

            {commentHits.length > 0 && (
              <CommandGroup heading="Comments">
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

            {actions.length > 0 && (
              <CommandGroup heading="Actions">
                {actions.map((a) => (
                  <CommandItem key={a.label} value={a.label} onSelect={() => run(a.run)}>
                    <a.icon className="size-4" /> {a.label}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

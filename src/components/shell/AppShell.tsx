import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  Calendar,
  CheckCheck,
  ChevronsUpDown,
  Check,
  CloudAlert,
  CloudCheck,
  CloudOff,
  Loader2,
  FolderKanban,
  Files,
  Home,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  PieChart,
  ShieldAlert,
  Plus,
  Search,
  Settings,
  Sparkles,
  Sun,
  User as UserIcon,
  Users,
  Laptop,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { useApp } from "@/lib/store";
import { signOutWithApi } from "@/lib/api";
import { relativeTime } from "@/lib/format";
import { OfflineBanner, PageSkeleton, UserAvatar } from "@/components/common/bits";
import { CommandPalette } from "@/components/shell/CommandPalette";
import { TaskDrawer } from "@/components/task/TaskDrawer";
import { NewTaskDialog } from "@/components/task/NewTaskDialog";
import { AiAssistant } from "@/components/ai/AiAssistant";

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/projects", label: "Projects", icon: FolderKanban },
  { to: "/tasks", label: "Tasks", icon: ListChecks },
  { to: "/calendar", label: "Calendar", icon: Calendar },
  { to: "/reports", label: "Reports", icon: PieChart },
  { to: "/reality", label: "Reality", icon: ShieldAlert },
  { to: "/team", label: "Team", icon: Users },
  { to: "/files", label: "Files", icon: Files },
  { to: "/notifications", label: "Notifications", icon: Bell },
  { to: "/profile", label: "Profile", icon: UserIcon },
  { to: "/settings", label: "Settings", icon: Settings },
] as const;

const mobileTabs = [
  { to: "/dashboard", label: "Home", icon: Home },
  { to: "/tasks", label: "Tasks", icon: ListChecks },
  { to: "/projects", label: "Projects", icon: FolderKanban },
  { to: "/calendar", label: "Calendar", icon: Calendar },
] as const;

const moreItems = navItems.filter((i) =>
  ["/reports", "/reality", "/team", "/files", "/notifications", "/profile", "/settings"].includes(
    i.to,
  ),
);

function SyncIndicator() {
  const { sync, offline } = useApp();
  const state = offline
    ? { text: "Offline", icon: CloudOff, tone: "text-warning" }
    : sync === "saving"
      ? { text: "Saving…", icon: Loader2, tone: "text-muted-foreground" }
      : sync === "saved"
        ? { text: "Saved", icon: CloudCheck, tone: "text-muted-foreground" }
        : sync === "error"
          ? { text: "Save failed", icon: CloudAlert, tone: "text-danger" }
          : null;
  return (
    <span className={cn("flex items-center gap-1 text-xs", state?.tone)} aria-live="polite">
      {state && (
        <>
          <state.icon
            className={cn("size-4", state.icon === Loader2 && "animate-spin")}
            aria-hidden
          />
          <span className="sr-only lg:not-sr-only">{state.text}</span>
        </>
      )}
    </span>
  );
}

function WorkspaceSwitcher({ compact = false }: { compact?: boolean }) {
  const { workspaces, workspaceId, setWorkspaceId } = useApp();
  const navigate = useNavigate();
  const active = workspaces.find((w) => w.id === workspaceId);
  if (!active) {
    return (
      <div
        className="flex h-9 items-center gap-2 rounded-md border border-border bg-card px-2"
        aria-label="Loading workspace"
      >
        <span className="size-6 animate-pulse rounded bg-muted" />
        {!compact && <span className="h-3 w-24 animate-pulse rounded bg-muted" />}
      </div>
    );
  }
  const identity = (
    <>
      <span
        className="grid size-6 shrink-0 place-items-center rounded bg-brand text-[11px] font-bold text-brand-foreground"
        title={compact ? active.name : undefined}
      >
        {active.initials}
      </span>
      {!compact && (
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium leading-tight">{active.name}</span>
          <span className="block truncate text-[11px] text-muted-foreground">{active.plan}</span>
        </span>
      )}
    </>
  );
  const box =
    "flex w-full min-w-0 items-center gap-2 rounded-md border border-border bg-card px-2 py-1.5 text-left";
  if (workspaces.length < 2) return <div className={box}>{identity}</div>;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(box, "transition-colors hover:bg-accent")}
          aria-label={`Switch workspace (current: ${active.name})`}
        >
          {identity}
          {!compact && (
            <ChevronsUpDown className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
        {workspaces.map((w) => (
          <DropdownMenuItem
            key={w.id}
            onSelect={() => {
              if (window.location.pathname.startsWith("/projects/")) {
                void navigate({ to: "/projects" });
              }
              setWorkspaceId(w.id);
            }}
          >
            <span className="grid size-5 place-items-center rounded bg-muted text-[10px] font-bold">
              {w.initials}
            </span>
            <span className="flex-1 truncate">{w.name}</span>
            {w.id === workspaceId && <Check className="size-4 text-brand" aria-hidden />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ThemeMenu() {
  const { theme, setTheme } = useApp();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Change theme" className="min-h-9 min-w-9">
          <Sun className="size-4 dark:hidden" aria-hidden />
          <Moon className="hidden size-4 dark:block" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => setTheme("light")}>
          <Sun className="size-4" /> Light{" "}
          {theme === "light" && <Check className="ml-auto size-4" />}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setTheme("dark")}>
          <Moon className="size-4" /> Dark{" "}
          {theme === "dark" && <Check className="ml-auto size-4" />}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setTheme("system")}>
          <Laptop className="size-4" /> System{" "}
          {theme === "system" && <Check className="ml-auto size-4" />}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function SidebarNav({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: (() => void) | undefined;
}) {
  const { notifications } = useApp();
  const unread = notifications.filter((n) => !n.read).length;
  return (
    <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2 py-3" aria-label="Main">
      {navItems.map((item) => {
        const link = (
          <Link
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            aria-label={collapsed ? item.label : undefined}
            activeProps={{
              className: "bg-sidebar-accent text-sidebar-accent-foreground font-medium",
            }}
            className={cn(
              "flex items-center gap-3 rounded-md px-2.5 py-2 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent/70",
              collapsed && "justify-center px-0",
            )}
          >
            <item.icon className="size-4 shrink-0" aria-hidden />
            {!collapsed && <span className="min-w-0 flex-1 truncate">{item.label}</span>}
            {item.to === "/notifications" && unread > 0 && (
              <span
                className={cn(
                  "rounded-full bg-brand px-1.5 py-0.5 text-[10px] font-semibold text-brand-foreground",
                  collapsed && "absolute translate-x-3 -translate-y-3",
                )}
              >
                {unread}
              </span>
            )}
          </Link>
        );
        if (!collapsed) return link;
        return (
          <Tooltip key={item.to}>
            <TooltipTrigger asChild>
              <div className="relative">{link}</div>
            </TooltipTrigger>
            <TooltipContent side="right">{item.label}</TooltipContent>
          </Tooltip>
        );
      })}
    </nav>
  );
}

function SidebarBody({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: (() => void) | undefined;
}) {
  const { setAiOpen } = useApp();
  return (
    <>
      <div className={cn("px-3 pt-3", collapsed && "px-2")}>
        <WorkspaceSwitcher compact={collapsed} />
      </div>
      <SidebarNav collapsed={collapsed} onNavigate={onNavigate} />
      <div className={cn("border-t border-sidebar-border p-2", collapsed && "px-1")}>
        <Button
          variant="ghost"
          className={cn("w-full justify-start gap-2 text-sm", collapsed && "justify-center px-0")}
          onClick={() => {
            onNavigate?.();
            setAiOpen(true);
          }}
          aria-label={collapsed ? "Workspace Assistant" : undefined}
        >
          <Sparkles className="size-4 text-brand" aria-hidden />
          {!collapsed && (
            <span className="min-w-0 flex-1 truncate text-left">Workspace Assistant</span>
          )}
        </Button>
      </div>
    </>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const {
    currentUser,
    notifications,
    markRead,
    markAllRead,
    openTask,
    setPaletteOpen,
    setNewTaskOpen,
    offline,
    canEdit,
    isHydrating,
    workspaceId,
  } = useApp();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const unread = notifications.filter((n) => !n.read).length;
  const [isMac, setIsMac] = useState(false);

  useEffect(() => {
    setIsMac(/Mac|iPhone|iPad/.test(navigator.userAgent));
  }, []);

  useEffect(() => {
    const stored = window.localStorage.getItem("tfp-sidebar");
    if (stored === "collapsed") setCollapsed(true);
  }, []);

  useEffect(() => {
    window.localStorage.setItem("tfp-sidebar", collapsed ? "collapsed" : "expanded");
  }, [collapsed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setPaletteOpen]);

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex min-h-screen w-full bg-surface">
        <aside
          className={cn(
            "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 md:flex",
            collapsed ? "w-[68px]" : "w-60",
          )}
        >
          <div
            className={cn(
              "flex items-center gap-2 border-b border-sidebar-border px-3 py-3",
              collapsed && "justify-center px-2",
            )}
          >
            <span className="grid size-7 shrink-0 place-items-center rounded-md bg-brand text-sm font-bold text-brand-foreground">
              T
            </span>
            {!collapsed && (
              <span className="min-w-0 flex-1 truncate text-sm font-semibold tracking-tight">
                TaskFlow
              </span>
            )}
            <Button
              variant="ghost"
              size="icon"
              className={cn("size-7", collapsed && "hidden")}
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
            >
              <PanelLeftClose className="size-4" aria-hidden />
            </Button>
          </div>
          {collapsed && (
            <div className="px-2 pt-2">
              <Button
                variant="ghost"
                size="icon"
                className="w-full"
                onClick={() => setCollapsed(false)}
                aria-label="Expand sidebar"
              >
                <PanelLeftOpen className="size-4" aria-hidden />
              </Button>
            </div>
          )}
          <SidebarBody collapsed={collapsed} />
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          {offline && <OfflineBanner />}
          <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
            <div className="flex h-14 items-center gap-2 px-3 sm:px-4">
              <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
                <SheetTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="md:hidden"
                    aria-label="Open navigation"
                  >
                    <Menu className="size-5" aria-hidden />
                  </Button>
                </SheetTrigger>
                <SheetContent
                  side="left"
                  className="flex w-72 flex-col gap-0 bg-sidebar p-0"
                  aria-describedby={undefined}
                >
                  <SheetHeader className="border-b border-sidebar-border px-4 py-3">
                    <SheetTitle className="text-sm">TaskFlow</SheetTitle>
                  </SheetHeader>
                  <div className="flex min-h-0 flex-1 flex-col">
                    <SidebarBody collapsed={false} onNavigate={() => setMobileNavOpen(false)} />
                  </div>
                </SheetContent>
              </Sheet>

              <div className="hidden min-w-0 flex-1 md:block">
                <button
                  onClick={() => setPaletteOpen(true)}
                  className="flex w-full max-w-md items-center gap-2 rounded-md border border-border bg-card px-3 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent"
                >
                  <Search className="size-4 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1 truncate text-left">
                    Search tasks, projects, people…
                  </span>
                  <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px]">
                    {isMac ? "⌘K" : "Ctrl K"}
                  </kbd>
                </button>
              </div>

              <span className="min-w-0 flex-1 truncate text-sm font-semibold md:hidden">
                TaskFlow
              </span>

              <div className="flex shrink-0 items-center gap-1">
                <SyncIndicator />
                <Button
                  variant="ghost"
                  size="icon"
                  className="md:hidden"
                  aria-label="Search"
                  onClick={() => setPaletteOpen(true)}
                >
                  <Search className="size-5" aria-hidden />
                </Button>
                {canEdit && (
                  <Button
                    size="sm"
                    className="hidden gap-1.5 sm:inline-flex"
                    onClick={() => setNewTaskOpen(true)}
                  >
                    <Plus className="size-4" aria-hidden /> New task
                  </Button>
                )}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="relative"
                      aria-label={`Notifications, ${unread} unread`}
                    >
                      <Bell className="size-5" aria-hidden />
                      {unread > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 grid min-w-[18px] h-[18px] place-items-center rounded-full bg-danger px-1 text-[10px] font-bold text-white ring-2 ring-background">
                          {unread > 9 ? "9+" : unread}
                        </span>
                      )}
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-80 p-0">
                    <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
                      <span className="text-sm font-semibold">Notifications</span>
                      {unread > 0 && (
                        <DropdownMenuItem
                          onSelect={(e) => {
                            e.preventDefault();
                            void markAllRead();
                          }}
                          className="cursor-pointer gap-1 p-1 text-xs font-medium text-brand"
                        >
                          <CheckCheck className="size-3.5" aria-hidden />
                          Mark all read
                        </DropdownMenuItem>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <div className="px-4 py-8 text-center">
                          <Bell className="mx-auto size-6 text-muted-foreground/60" />
                          <p className="mt-2 text-xs font-medium text-foreground">
                            No notifications yet
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">
                            Real-time updates will appear here.
                          </p>
                        </div>
                      ) : (
                        notifications.slice(0, 6).map((n) => (
                          <DropdownMenuItem
                            key={n.id}
                            onSelect={() => {
                              void markRead(n.id);
                              if (n.taskId) {
                                openTask(n.taskId);
                              } else if (n.projectId) {
                                void navigate({
                                  to: "/projects/$id",
                                  params: { id: n.projectId },
                                });
                              } else {
                                void navigate({ to: "/notifications" });
                              }
                            }}
                            className={cn(
                              "flex w-full cursor-pointer items-start gap-2.5 rounded-none border-b border-border/50 px-3 py-2.5 text-left last:border-b-0",
                              !n.read && "bg-brand-soft/20",
                            )}
                          >
                            <span
                              className={cn(
                                "mt-1.5 size-2 shrink-0 rounded-full",
                                n.read ? "bg-transparent" : "bg-brand",
                              )}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-xs font-medium text-foreground">
                                {n.title}
                              </p>
                              {n.body && (
                                <p className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                                  {n.body}
                                </p>
                              )}
                              <p className="mt-1 text-[10px] text-muted-foreground">
                                {relativeTime(n.createdAt)}
                              </p>
                            </div>
                          </DropdownMenuItem>
                        ))
                      )}
                    </div>
                    <div className="border-t border-border p-1">
                      <DropdownMenuItem asChild>
                        <Link
                          to="/notifications"
                          className="cursor-pointer justify-center text-xs font-medium text-brand"
                        >
                          View all notifications
                        </Link>
                      </DropdownMenuItem>
                    </div>
                  </DropdownMenuContent>
                </DropdownMenu>
                <ThemeMenu />
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="rounded-full" aria-label="Account menu">
                      <UserAvatar user={currentUser} showPresence />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuLabel>
                      <div className="truncate text-sm font-medium">{currentUser.name}</div>
                      <div className="truncate text-xs font-normal text-muted-foreground">
                        {currentUser.email}
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link to="/profile">
                        <UserIcon className="size-4" /> Profile
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem asChild>
                      <Link to="/settings">
                        <Settings className="size-4" /> Settings
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onSelect={() => {
                        void signOutWithApi().finally(() => {
                          void navigate({ to: "/login" });
                        });
                      }}
                    >
                      <LogOut className="size-4" /> Sign out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </header>

          <main className="min-w-0 flex-1 px-3 pt-4 pb-24 sm:px-5 sm:pt-6 md:pb-8">
            <div className="mx-auto w-full max-w-[1400px]">
              {isHydrating ? <PageSkeleton /> : children}
            </div>
          </main>

          <nav
            className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-border bg-background/95 backdrop-blur md:hidden"
            aria-label="Primary"
          >
            {mobileTabs.map((tab) => {
              const active = pathname.startsWith(tab.to);
              return (
                <Link
                  key={tab.to}
                  to={tab.to}
                  className={cn(
                    "flex min-h-14 flex-col items-center justify-center gap-1 text-[11px]",
                    active ? "text-brand" : "text-muted-foreground",
                  )}
                >
                  <tab.icon className="size-5" aria-hidden />
                  {tab.label}
                </Link>
              );
            })}
            <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
              <SheetTrigger asChild>
                <button className="flex min-h-14 flex-col items-center justify-center gap-1 text-[11px] text-muted-foreground">
                  <MoreHorizontal className="size-5" aria-hidden />
                  More
                </button>
              </SheetTrigger>
              <SheetContent
                side="bottom"
                className="max-h-[85dvh] overflow-y-auto rounded-t-xl"
                aria-describedby={undefined}
              >
                <SheetHeader>
                  <SheetTitle>More</SheetTitle>
                </SheetHeader>
                <div className="grid grid-cols-3 gap-2 p-4 pb-8">
                  {moreItems.map((item) => (
                    <Link
                      key={item.to}
                      to={item.to}
                      onClick={() => setMoreOpen(false)}
                      className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card p-3 text-xs"
                    >
                      <item.icon className="size-5 text-brand" aria-hidden />
                      {item.label}
                    </Link>
                  ))}
                </div>
              </SheetContent>
            </Sheet>
          </nav>

          {canEdit && (
            <Button
              size="icon"
              className="fixed right-4 bottom-20 z-40 size-12 rounded-full shadow-lg md:hidden"
              onClick={() => setNewTaskOpen(true)}
              aria-label="New task"
            >
              <Plus className="size-5" aria-hidden />
            </Button>
          )}
        </div>

        <CommandPalette />
        <TaskDrawer />
        <NewTaskDialog />
        {/* Keyed so a conversation never carries over to another workspace. */}
        <AiAssistant key={workspaceId} />
      </div>
    </TooltipProvider>
  );
}

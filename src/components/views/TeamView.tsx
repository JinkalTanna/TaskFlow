import { useState } from "react";
import {
  MoreHorizontal,
  UserPlus,
  Users,
  Briefcase,
  CheckCircle2,
  AlertCircle,
  Clock,
  Shield,
  Crown,
  Mail,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PageHeader, UserAvatar, PresenceDot, EmptyState } from "@/components/common/bits";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { MemberRole, User } from "@/data/types";
import { toast } from "sonner";

const roleIcon: Record<MemberRole, typeof Crown> = {
  Owner: Crown,
  Admin: Shield,
  Member: Users,
  Viewer: Briefcase,
};

const roleColors: Record<MemberRole, string> = {
  Owner: "text-brand bg-brand-soft border-brand/20",
  Admin: "text-info bg-info-soft border-info/20",
  Member: "text-muted-foreground bg-muted border-border",
  Viewer: "text-muted-foreground bg-muted border-border",
};

function WorkloadBar({ count, max }: { count: number; max: number }) {
  const pct = max > 0 ? Math.round((count / max) * 100) : 0;
  const level = pct >= 80 ? "overloaded" : pct >= 50 ? "high" : "balanced";
  const barColor =
    level === "overloaded" ? "bg-danger" : level === "high" ? "bg-warning" : "bg-success";
  const label = level === "overloaded" ? "Overloaded" : level === "high" ? "High" : "Balanced";

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-muted-foreground">Workload</span>
        <span
          className={cn(
            "font-medium",
            level === "overloaded"
              ? "text-danger"
              : level === "high"
                ? "text-warning"
                : "text-success",
          )}
        >
          {label}
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full transition-all", barColor)}
          style={{ width: `${Math.min(100, pct)}%` }}
        />
      </div>
    </div>
  );
}

function MemberCard({
  user,
  taskCount,
  completedCount,
  overdueCount,
  maxTasks,
}: {
  user: User;
  taskCount: number;
  completedCount: number;
  overdueCount: number;
  maxTasks: number;
}) {
  const { currentUser, removeMember, changeRole } = useApp();
  const [removeOpen, setRemoveOpen] = useState(false);
  const RoleIcon = roleIcon[user.role];
  const isCurrentUser = user.id === currentUser.id;

  return (
    <>
      <Card className="group flex flex-col gap-0 overflow-hidden border-border/80 bg-card shadow-sm transition-all hover:shadow-md">
        {/* Amber top accent strip for Owner */}
        {user.role === "Owner" && (
          <div className="h-0.5 w-full bg-gradient-to-r from-brand via-amber-300 to-transparent" />
        )}
        <CardHeader className="pb-3 pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="relative">
                <UserAvatar user={user} size="lg" showPresence />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-semibold text-foreground">
                    {user.name}
                  </span>
                  {isCurrentUser && (
                    <span className="rounded-full bg-brand-soft px-1.5 py-0.5 text-[10px] font-medium text-brand">
                      You
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground truncate">{user.title}</p>
                <div className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Mail className="size-3" />
                  <span className="truncate">{user.email}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium",
                  roleColors[user.role],
                )}
              >
                <RoleIcon className="size-3" />
                {user.role}
              </span>
              {!isCurrentUser && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <MoreHorizontal className="size-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuLabel>Actions</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={() => changeRole(user.id, "Admin")}>
                      Make Admin
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => changeRole(user.id, "Member")}>
                      Make Member
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={() => changeRole(user.id, "Viewer")}>
                      Make Viewer
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-danger focus:text-danger"
                      onSelect={() => setRemoveOpen(true)}
                    >
                      Remove from workspace
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 pb-4">
          {/* Stats */}
          <div className="grid grid-cols-3 divide-x divide-border rounded-lg border border-border bg-surface text-center">
            <div className="flex flex-col items-center py-2.5 px-2">
              <div className="flex items-center gap-1 text-xs font-semibold text-foreground">
                <Clock className="size-3 text-info" />
                {taskCount}
              </div>
              <div className="text-[10px] text-muted-foreground">Open</div>
            </div>
            <div className="flex flex-col items-center py-2.5 px-2">
              <div className="flex items-center gap-1 text-xs font-semibold text-foreground">
                <CheckCircle2 className="size-3 text-success" />
                {completedCount}
              </div>
              <div className="text-[10px] text-muted-foreground">Done</div>
            </div>
            <div className="flex flex-col items-center py-2.5 px-2">
              <div className="flex items-center gap-1 text-xs font-semibold text-foreground">
                <AlertCircle className="size-3 text-danger" />
                {overdueCount}
              </div>
              <div className="text-[10px] text-muted-foreground">Overdue</div>
            </div>
          </div>

          <WorkloadBar count={taskCount} max={maxTasks} />

          {/* Presence & timezone */}
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <PresenceDot presence={user.presence} className="static size-2 border-0" />
              <span className="capitalize">{user.presence}</span>
            </div>
            <span className="truncate">{user.timezone}</span>
          </div>
        </CardContent>
      </Card>

      <AlertDialog open={removeOpen} onOpenChange={setRemoveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {user.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove {user.name} from the workspace. They will lose access to all projects
              and tasks.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-white hover:bg-danger/90"
              onClick={() => {
                removeMember(user.id);
                toast.success(`${user.name} removed from workspace`);
                setRemoveOpen(false);
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function TeamView() {
  const { users, tasks, currentUser, addMember } = useApp();
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState("");
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteTitle, setInviteTitle] = useState("");
  const [inviteRole, setInviteRole] = useState<MemberRole>("Member");
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  const maxTasks = Math.max(
    1,
    ...users.map(
      (u) => tasks.filter((t) => t.assigneeId === u.id && t.status !== "completed").length,
    ),
  );

  const stats = {
    total: users.length,
    online: users.filter((u) => u.presence === "online").length,
    admins: users.filter((u) => u.role === "Admin" || u.role === "Owner").length,
  };

  const selectedUserTasks = selectedUser
    ? tasks.filter((t) => t.assigneeId === selectedUser.id)
    : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title="Team"
        description={`${stats.total} members · ${stats.online} online now`}
        actions={
          <Button onClick={() => setInviteOpen(true)} className="gap-1.5">
            <UserPlus className="size-4" />
            Add Team Member
          </Button>
        }
      />

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="text-2xl font-bold text-foreground">{stats.total}</div>
          <div className="mt-0.5 text-xs text-muted-foreground">Total Members</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="text-2xl font-bold text-success">{stats.online}</div>
          <div className="mt-0.5 text-xs text-muted-foreground">Online Now</div>
        </div>
        <div className="col-span-2 rounded-xl border border-border bg-card p-4 shadow-sm sm:col-span-1">
          <div className="text-2xl font-bold text-brand">{stats.admins}</div>
          <div className="mt-0.5 text-xs text-muted-foreground">Admins / Owners</div>
        </div>
      </div>

      {/* Member grid */}
      {users.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No team members yet"
          description="Invite your team to start collaborating on projects and tasks."
          action={
            <Button onClick={() => setInviteOpen(true)} className="gap-1.5">
              <UserPlus className="size-4" /> Add Team Member
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {users.map((user) => {
            const userTasks = tasks.filter((t) => t.assigneeId === user.id);
            const open = userTasks.filter((t) => t.status !== "completed").length;
            const completed = userTasks.filter((t) => t.status === "completed").length;
            const now = new Date().toISOString();
            const overdue = userTasks.filter(
              (t) => t.dueDate && t.dueDate < now && t.status !== "completed",
            ).length;
            return (
              <div
                key={user.id}
                onClick={() => setSelectedUser(user)}
                className="cursor-pointer transition-transform hover:scale-[1.01]"
              >
                <MemberCard
                  user={user}
                  taskCount={open}
                  completedCount={completed}
                  overdueCount={overdue}
                  maxTasks={maxTasks}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Invite dialog */}
      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add Team Member</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="invite-name">Full Name</Label>
              <Input
                id="invite-name"
                placeholder="e.g. Alex Morgan"
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="invite-email">Email address</Label>
              <Input
                id="invite-email"
                type="email"
                placeholder="alex@example.com"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="invite-title">Job Title</Label>
              <Input
                id="invite-title"
                placeholder="e.g. Frontend Engineer"
                value={inviteTitle}
                onChange={(e) => setInviteTitle(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="invite-role">Role</Label>
              <Select value={inviteRole} onValueChange={(v) => setInviteRole(v as MemberRole)}>
                <SelectTrigger id="invite-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Admin">Admin</SelectItem>
                  <SelectItem value="Member">Member</SelectItem>
                  <SelectItem value="Viewer">Viewer</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setInviteOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                if (!inviteEmail.trim()) {
                  toast.error("Please provide an email address");
                  return;
                }
                const newM = addMember(inviteName, inviteEmail, inviteRole, inviteTitle);
                toast.success(`Team member ${newM.name} added successfully!`);
                setInviteName("");
                setInviteEmail("");
                setInviteTitle("");
                setInviteOpen(false);
              }}
              className="gap-1.5"
            >
              <UserPlus className="size-4" /> Add Member
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Member Tasks Dialog */}
      <Dialog open={!!selectedUser} onOpenChange={(o) => !o && setSelectedUser(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3">
              {selectedUser && <UserAvatar user={selectedUser} size="md" showPresence />}
              <div>
                <span className="font-bold">{selectedUser?.name}</span>
                <span className="block text-xs font-normal text-muted-foreground">
                  {selectedUser?.title} · {selectedUser?.role}
                </span>
              </div>
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Assigned Tasks ({selectedUserTasks.length})
            </h4>
            <div className="max-h-[300px] overflow-y-auto space-y-2 pr-1">
              {selectedUserTasks.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  No tasks assigned to this member.
                </p>
              ) : (
                selectedUserTasks.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded-lg border border-border bg-card p-2.5 text-xs"
                  >
                    <span className="font-medium text-foreground truncate">{t.title}</span>
                    <span className="font-mono text-[10px] text-muted-foreground uppercase">
                      {t.status.replace("_", " ")}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedUser(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

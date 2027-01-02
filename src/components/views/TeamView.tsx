import { useState } from "react";
import {
  MoreHorizontal,
  UserPlus,
  Users,
  Briefcase,
  CheckCircle2,
  AlertCircle,
  Clock,
  Copy,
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
import { PageHeader, UserAvatar } from "@/components/common/bits";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/utils";
import { formatDate, isOverdue, statusLabels } from "@/lib/format";
import type { MemberRole, User, WorkspaceInvitation } from "@/data/types";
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

const assignableRoles: MemberRole[] = ["Admin", "Member", "Viewer"];

/** Levels are based on the number of open tasks, not on a comparison between teammates. */
function workload(open: number) {
  if (open === 0) return { label: "No open tasks", text: "text-muted-foreground", bar: "bg-muted" };
  if (open < 5) return { label: "Light", text: "text-success", bar: "bg-success" };
  if (open < 10) return { label: "Moderate", text: "text-warning", bar: "bg-warning" };
  return { label: "Heavy", text: "text-danger", bar: "bg-danger" };
}

function WorkloadBar({ count }: { count: number }) {
  const level = workload(count);
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-muted-foreground">Workload</span>
        <span className={cn("font-medium", level.text)}>{level.label}</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className={cn("h-full rounded-full transition-all", level.bar)}
          style={{ width: `${Math.min(100, count * 10)}%` }}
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
  onOpen,
}: {
  user: User;
  taskCount: number;
  completedCount: number;
  overdueCount: number;
  onOpen: () => void;
}) {
  const { currentUser, isAdmin, removeMember, changeRole } = useApp();
  const [removeOpen, setRemoveOpen] = useState(false);
  const RoleIcon = roleIcon[user.role];
  const isCurrentUser = user.id === currentUser.id;
  const manageable = isAdmin && !isCurrentUser && user.role !== "Owner";

  const setRole = async (role: MemberRole) => {
    if (await changeRole(user.id, role)) toast.success(`${user.name} is now ${role}`);
  };

  const remove = async () => {
    if (await removeMember(user.id)) toast.success(`${user.name} removed from workspace`);
  };

  return (
    <>
      <Card
        onClick={onOpen}
        className="flex cursor-pointer flex-col gap-0 overflow-hidden border-border/80 bg-card shadow-sm transition-all hover:shadow-md"
      >
        {/* Amber top accent strip for Owner */}
        {user.role === "Owner" && (
          <div className="h-0.5 w-full bg-gradient-to-r from-brand via-amber-300 to-transparent" />
        )}
        <CardHeader className="pb-3 pt-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <UserAvatar user={user} size="lg" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    className="truncate text-sm font-semibold text-foreground hover:text-brand"
                    aria-label={`View tasks assigned to ${user.name}`}
                  >
                    {user.name}
                  </button>
                  {isCurrentUser && (
                    <span className="rounded-full bg-brand-soft px-1.5 py-0.5 text-[10px] font-medium text-brand">
                      You
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground truncate">{user.title}</p>
                <div className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                  <Mail className="size-3 shrink-0" />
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
              {manageable && (
                // Menu events bubble through the React tree even though it is portaled.
                <div onClick={(e) => e.stopPropagation()}>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-7"
                        aria-label={`Manage ${user.name}`}
                      >
                        <MoreHorizontal className="size-4" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      <DropdownMenuLabel>Actions</DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      {assignableRoles
                        .filter((role) => role !== user.role)
                        .map((role) => (
                          <DropdownMenuItem key={role} onSelect={() => void setRole(role)}>
                            Make {role}
                          </DropdownMenuItem>
                        ))}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="text-danger focus:text-danger"
                        onSelect={() => setRemoveOpen(true)}
                      >
                        Remove from workspace
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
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

          <WorkloadBar count={taskCount} />

          <div className="truncate text-right text-[11px] text-muted-foreground">
            {user.timezone}
          </div>
        </CardContent>
      </Card>

      {/* Outside the card so its clicks don't open the task list. */}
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
              onClick={() => void remove()}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function PendingInvitations({ invitations }: { invitations: WorkspaceInvitation[] }) {
  const { revokeInvitation } = useApp();

  const copyLink = async (invitation: WorkspaceInvitation) => {
    const link = `${window.location.origin}/invite/${invitation.token}`;
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Invite link copied");
    } catch {
      toast.error("Couldn't copy. Copy this link manually:", { description: link });
    }
  };

  const revoke = async (invitation: WorkspaceInvitation) => {
    if (await revokeInvitation(invitation.id)) {
      toast.success(`Invitation for ${invitation.email} revoked`);
    }
  };

  return (
    <Card className="border-border/80 shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Pending invitations ({invitations.length})</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {invitations.map((invitation) => (
          <div
            key={invitation.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border px-3 py-2"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{invitation.email}</p>
              <p className="text-xs text-muted-foreground">
                {invitation.role} · expires {formatDate(invitation.expiresAt)}
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => void copyLink(invitation)}
              >
                <Copy className="size-3.5" /> Copy link
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="text-danger hover:text-danger"
                onClick={() => void revoke(invitation)}
              >
                Revoke
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function InviteDialog({ onClose }: { onClose: () => void }) {
  const { inviteMember } = useApp();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberRole>("Member");
  const [sending, setSending] = useState(false);

  // inviteMember validates the address, rejects duplicates and reports the outcome.
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    const ok = await inviteMember({ email, role });
    setSending(false);
    if (ok) onClose();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add Team Member</DialogTitle>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="invite-email">Email address</Label>
            <Input
              id="invite-email"
              type="email"
              required
              placeholder="alex@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="invite-role">Role</Label>
            <Select value={role} onValueChange={(v) => setRole(v as MemberRole)}>
              <SelectTrigger id="invite-role">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {assignableRoles.map((r) => (
                  <SelectItem key={r} value={r}>
                    {r}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={sending} className="gap-1.5">
              <UserPlus className="size-4" /> {sending ? "Sending…" : "Send invite"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TeamView() {
  const { users, tasks, isAdmin, invitations, currentUser, removeMember } = useApp();
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);

  const admins = users.filter((u) => u.role === "Admin" || u.role === "Owner").length;
  const openAssigned = tasks.filter((t) => t.assigneeId && t.status !== "completed").length;

  const selectedUserTasks = selectedUser
    ? tasks.filter((t) => t.assigneeId === selectedUser.id)
    : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title="Team"
        description={`${users.length} member${users.length === 1 ? "" : "s"}`}
        actions={
          <>
            {currentUser.role !== "Owner" && (
              <Button variant="outline" onClick={() => setLeaveOpen(true)}>
                Leave workspace
              </Button>
            )}
            {isAdmin && (
              <Button onClick={() => setInviteOpen(true)} className="gap-1.5">
                <UserPlus className="size-4" />
                Add Team Member
              </Button>
            )}
          </>
        }
      />

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="text-2xl font-bold text-foreground">{users.length}</div>
          <div className="mt-0.5 text-xs text-muted-foreground">Total Members</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-sm">
          <div className="text-2xl font-bold text-success">{openAssigned}</div>
          <div className="mt-0.5 text-xs text-muted-foreground">Open Assigned Tasks</div>
        </div>
        <div className="col-span-2 rounded-xl border border-border bg-card p-4 shadow-sm sm:col-span-1">
          <div className="text-2xl font-bold text-brand">{admins}</div>
          <div className="mt-0.5 text-xs text-muted-foreground">Admins / Owners</div>
        </div>
      </div>

      {/* Member grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
        {users.map((user) => {
          const userTasks = tasks.filter((t) => t.assigneeId === user.id);
          const completed = userTasks.filter((t) => t.status === "completed").length;
          const overdue = userTasks.filter((t) => isOverdue(t.dueDate, t.status)).length;
          return (
            <MemberCard
              key={user.id}
              user={user}
              taskCount={userTasks.length - completed}
              completedCount={completed}
              overdueCount={overdue}
              onOpen={() => setSelectedUser(user)}
            />
          );
        })}
      </div>

      {isAdmin && invitations.length > 0 && <PendingInvitations invitations={invitations} />}

      {inviteOpen && <InviteDialog onClose={() => setInviteOpen(false)} />}

      <AlertDialog open={leaveOpen} onOpenChange={setLeaveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Leave this workspace?</AlertDialogTitle>
            <AlertDialogDescription>
              You will lose access to its projects and tasks until you are invited again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => void removeMember(currentUser.id)}>
              Leave workspace
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Member Tasks Dialog */}
      <Dialog open={!!selectedUser} onOpenChange={(o) => !o && setSelectedUser(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3">
              {selectedUser && <UserAvatar user={selectedUser} size="md" />}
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
                    className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-2.5 text-xs"
                  >
                    <span className="font-medium text-foreground truncate">{t.title}</span>
                    <span className="shrink-0 font-mono text-[10px] text-muted-foreground uppercase">
                      {statusLabels[t.status]}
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

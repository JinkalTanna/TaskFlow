import { useNavigate } from "@tanstack/react-router";
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  UserCheck,
  UserPlus,
  Calendar,
  MessageSquare,
  Flag,
  AtSign,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, UserAvatar, EmptyState } from "@/components/common/bits";
import { useApp } from "@/lib/store";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AppNotification } from "@/data/types";

const notifIcon: Record<AppNotification["type"], typeof Bell> = {
  assignment: UserCheck,
  reassignment: UserPlus,
  due: Calendar,
  mention: AtSign,
  milestone: Flag,
  comment: MessageSquare,
  completed: CheckCircle2,
  invite: UserPlus,
  update: RefreshCw,
};

const notifColor: Record<AppNotification["type"], string> = {
  assignment: "text-brand bg-brand-soft",
  reassignment: "text-brand bg-brand-soft",
  due: "text-warning bg-warning-soft",
  mention: "text-info bg-info-soft",
  milestone: "text-success bg-success-soft",
  comment: "text-muted-foreground bg-muted",
  completed: "text-success bg-success-soft",
  invite: "text-info bg-info-soft",
  update: "text-muted-foreground bg-muted",
};

function NotificationItem({ notif }: { notif: AppNotification }) {
  const navigate = useNavigate();
  const { users, markRead, openTask } = useApp();
  const actor = users.find((u) => u.id === notif.actorId);
  const Icon = notifIcon[notif.type];
  const colorClass = notifColor[notif.type];

  return (
    <div
      onClick={() => {
        markRead(notif.id);
        if (notif.taskId) {
          openTask(notif.taskId);
        } else if (notif.projectId) {
          void navigate({ to: "/projects/$id", params: { id: notif.projectId } });
        }
      }}
      className={cn(
        "group flex cursor-pointer gap-4 rounded-xl border p-4 transition-all hover:shadow-sm",
        notif.read
          ? "border-border/60 bg-card"
          : "border-brand/20 bg-brand-soft/10 hover:border-brand/30",
      )}
    >
      {/* Icon or avatar */}
      <div className="relative shrink-0">
        {actor ? (
          <UserAvatar user={actor} size="md" />
        ) : (
          <div className={cn("grid size-8 place-items-center rounded-full", colorClass)}>
            <Icon className="size-4" />
          </div>
        )}
        {actor && (
          <div
            className={cn(
              "absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full text-[9px]",
              colorClass,
            )}
          >
            <Icon className="size-2.5" />
          </div>
        )}
        {/* Unread dot */}
        {!notif.read && (
          <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-brand ring-2 ring-background" />
        )}
      </div>

      {/* Content */}
      <div className="min-w-0 flex-1">
        <p
          className={cn("text-sm", notif.read ? "text-foreground" : "font-medium text-foreground")}
        >
          {notif.title}
        </p>
        {notif.body && (
          <p className="mt-0.5 text-xs text-muted-foreground line-clamp-2">{notif.body}</p>
        )}
        <p className="mt-1.5 text-[11px] text-muted-foreground">{relativeTime(notif.createdAt)}</p>
      </div>

      {/* Mark read indicator */}
      {!notif.read && (
        <div className="flex shrink-0 items-start">
          <span className="mt-1 size-2 rounded-full bg-brand" aria-label="Unread" />
        </div>
      )}
    </div>
  );
}

export function NotificationsView() {
  const { notifications, markAllRead } = useApp();
  const unread = notifications.filter((n) => !n.read);
  const read = notifications.filter((n) => n.read);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        description={
          unread.length > 0
            ? `${unread.length} unread notification${unread.length !== 1 ? "s" : ""}`
            : "All caught up!"
        }
        actions={
          unread.length > 0 ? (
            <Button variant="outline" size="sm" onClick={markAllRead} className="gap-1.5">
              <CheckCheck className="size-4" />
              Mark all read
            </Button>
          ) : undefined
        }
      />

      {notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications"
          description="You're all caught up. Notifications about tasks, mentions, and milestones will appear here."
        />
      ) : (
        <div className="space-y-6">
          {/* Unread */}
          {unread.length > 0 && (
            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  New · {unread.length}
                </h2>
              </div>
              <div className="space-y-2">
                {unread.map((n) => (
                  <NotificationItem key={n.id} notif={n} />
                ))}
              </div>
            </section>
          )}

          {/* Read */}
          {read.length > 0 && (
            <section>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Earlier
              </h2>
              <div className="space-y-2">
                {read.map((n) => (
                  <NotificationItem key={n.id} notif={n} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

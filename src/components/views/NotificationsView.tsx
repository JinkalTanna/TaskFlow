import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import {
  Bell,
  Check,
  CheckCheck,
  CheckCircle2,
  MailOpen,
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
import { supabase } from "@/lib/supabase";
import { relativeTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AppNotification } from "@/data/types";
import { toast } from "sonner";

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

function NotificationItem({
  notif,
  isRead,
  onToggleRead,
  onMarkRead,
}: {
  notif: AppNotification;
  isRead: boolean;
  onToggleRead: (notif: AppNotification, nextRead: boolean) => void;
  onMarkRead: (id: string) => void;
}) {
  const navigate = useNavigate();
  const { users, openTask } = useApp();
  const actor = users.find((u) => u.id === notif.actorId);
  const Icon = notifIcon[notif.type];
  const colorClass = notifColor[notif.type];

  return (
    <div
      onClick={() => {
        if (!isRead) {
          onMarkRead(notif.id);
        }
        if (notif.taskId) {
          openTask(notif.taskId);
        } else if (notif.projectId) {
          void navigate({ to: "/projects/$id", params: { id: notif.projectId } });
        }
      }}
      className={cn(
        "group flex cursor-pointer gap-4 rounded-xl border p-4 transition-all hover:shadow-sm",
        isRead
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
        {!isRead && (
          <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-brand ring-2 ring-background" />
        )}
      </div>

      {/* Content */}
      <div className="min-w-0 flex-1">
        <p className={cn("text-sm", isRead ? "text-foreground" : "font-medium text-foreground")}>
          {notif.title}
        </p>
        {notif.body && (
          <p className="mt-0.5 text-xs text-muted-foreground line-clamp-2">{notif.body}</p>
        )}
        <p className="mt-1.5 text-[11px] text-muted-foreground">{relativeTime(notif.createdAt)}</p>
      </div>

      {/* Read / Unread toggle */}
      <div className="flex shrink-0 items-start gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 gap-1 px-2 text-xs text-muted-foreground opacity-80 hover:opacity-100"
          aria-label={isRead ? "Mark as unread" : "Mark as read"}
          onClick={(e) => {
            e.stopPropagation();
            onToggleRead(notif, !isRead);
          }}
        >
          {isRead ? (
            <>
              <MailOpen className="size-3.5" />
              <span className="hidden sm:inline">Mark unread</span>
            </>
          ) : (
            <>
              <Check className="size-3.5" />
              <span className="hidden sm:inline">Mark read</span>
            </>
          )}
        </Button>
        {!isRead && <span className="mt-2 size-2 rounded-full bg-brand" aria-label="Unread" />}
      </div>
    </div>
  );
}

export function NotificationsView() {
  const { notifications, markRead, markAllRead } = useApp();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [readOverrides, setReadOverrides] = useState<Record<string, boolean>>({});

  const isNotifRead = (notif: AppNotification) => readOverrides[notif.id] ?? notif.read;

  const handleMarkRead = (id: string) => {
    setReadOverrides((prev) => ({ ...prev, [id]: true }));
    markRead(id);
  };

  const handleToggleRead = (notif: AppNotification, nextRead: boolean) => {
    setReadOverrides((prev) => ({ ...prev, [notif.id]: nextRead }));
    if (nextRead) {
      markRead(notif.id);
      return;
    }

    if (supabase) {
      void supabase
        .from("notifications")
        .update({ is_read: false })
        .eq("id", notif.id)
        .then(({ error }) => {
          if (error) {
            toast.error("Could not mark notification as unread");
            setReadOverrides((prev) => ({ ...prev, [notif.id]: true }));
          }
        });
    }
  };

  const handleMarkAllRead = () => {
    const next: Record<string, boolean> = {};
    for (const n of notifications) {
      next[n.id] = true;
    }
    setReadOverrides(next);
    markAllRead();
  };

  const unread = notifications.filter((n) => !isNotifRead(n));
  const read = notifications.filter((n) => isNotifRead(n));
  const showReadSection = filter === "all" && read.length > 0;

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
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5"
              role="group"
              aria-label="Filter notifications"
            >
              <Button
                type="button"
                variant={filter === "all" ? "secondary" : "ghost"}
                size="sm"
                className="h-7 px-3 text-xs"
                onClick={() => setFilter("all")}
              >
                All ({notifications.length})
              </Button>
              <Button
                type="button"
                variant={filter === "unread" ? "secondary" : "ghost"}
                size="sm"
                className="h-7 px-3 text-xs"
                onClick={() => setFilter("unread")}
              >
                Unread ({unread.length})
              </Button>
            </div>
            {unread.length > 0 && (
              <Button variant="outline" size="sm" onClick={handleMarkAllRead} className="gap-1.5">
                <CheckCheck className="size-4" />
                Mark all read
              </Button>
            )}
          </div>
        }
      />

      {notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No notifications"
          description="You're all caught up. Notifications about tasks, mentions, and milestones will appear here."
        />
      ) : filter === "unread" && unread.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="No unread notifications"
          description="You're all caught up. Switch to All to view earlier notifications."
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
                  <NotificationItem
                    key={n.id}
                    notif={n}
                    isRead={false}
                    onToggleRead={handleToggleRead}
                    onMarkRead={handleMarkRead}
                  />
                ))}
              </div>
            </section>
          )}

          {/* Read */}
          {showReadSection && (
            <section>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Earlier
              </h2>
              <div className="space-y-2">
                {read.map((n) => (
                  <NotificationItem
                    key={n.id}
                    notif={n}
                    isRead={true}
                    onToggleRead={handleToggleRead}
                    onMarkRead={handleMarkRead}
                  />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

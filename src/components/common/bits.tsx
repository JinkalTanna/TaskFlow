import type { ReactNode } from "react";
import { AlertTriangle, Inbox, WifiOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { Presence, TaskPriority, TaskStatus, User } from "@/data/types";
import { priorityClasses, priorityLabels, statusClasses, statusLabels } from "@/lib/format";

export function StatusBadge({ status, className }: { status: TaskStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap",
        statusClasses(status),
        className,
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {statusLabels[status]}
    </span>
  );
}

const priorityGlyph: Record<TaskPriority, string> = {
  urgent: "!!!",
  high: "!!",
  medium: "!",
  low: "–",
};

export function PriorityBadge({
  priority,
  className,
}: {
  priority: TaskPriority;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium whitespace-nowrap",
        priorityClasses(priority),
        className,
      )}
    >
      <span aria-hidden className="font-mono text-[10px] leading-none">
        {priorityGlyph[priority]}
      </span>
      {priorityLabels[priority]}
    </span>
  );
}

export function UserAvatar({
  user,
  size = "md",
  showPresence = false,
  className,
}: {
  user?: User | null | undefined;
  size?: "xs" | "sm" | "md" | "lg" | undefined;
  showPresence?: boolean | undefined;
  className?: string | undefined;
}) {
  const sizes = {
    xs: "size-5 text-[10px]",
    sm: "size-6 text-[11px]",
    md: "size-8 text-xs",
    lg: "size-12 text-base",
  } as const;
  if (!user) {
    return (
      <span
        className={cn(
          "inline-flex items-center justify-center rounded-full border border-dashed border-border bg-muted font-medium text-muted-foreground",
          sizes[size],
          className,
        )}
        title="Unassigned"
      >
        ?
      </span>
    );
  }
  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      <span
        className={cn(
          "inline-flex items-center justify-center rounded-full font-semibold",
          user.color,
          sizes[size],
        )}
        title={user.name}
        aria-label={user.name}
      >
        {user.initials}
      </span>
      {showPresence && <PresenceDot presence={user.presence} />}
    </span>
  );
}

export function PresenceDot({ presence, className }: { presence: Presence; className?: string }) {
  const map: Record<Presence, string> = {
    online: "bg-success",
    away: "bg-warning",
    offline: "bg-muted-foreground/50",
  };
  return (
    <span
      className={cn(
        "absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-card",
        map[presence],
        className,
      )}
      aria-hidden
    />
  );
}

export function AvatarStack({ users, max = 3 }: { users: (User | undefined)[]; max?: number }) {
  const visible = users.filter(Boolean).slice(0, max) as User[];
  const extra = users.filter(Boolean).length - visible.length;
  return (
    <div className="flex items-center -space-x-1.5">
      {visible.map((u) => (
        <UserAvatar key={u.id} user={u} size="sm" className="ring-2 ring-card rounded-full" />
      ))}
      {extra > 0 && (
        <span className="inline-flex size-6 items-center justify-center rounded-full bg-muted text-[11px] font-medium text-muted-foreground ring-2 ring-card">
          +{extra}
        </span>
      )}
    </div>
  );
}

export function ProgressBar({ value, className }: { value: number; className?: string }) {
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}>
      <div
        className="h-full rounded-full bg-brand transition-all"
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={100}
      />
    </div>
  );
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
}: {
  icon?: typeof Inbox;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border px-6 py-14 text-center">
      <span className="mb-3 inline-flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <Icon className="size-5" aria-hidden />
      </span>
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ErrorState({
  title = "Couldn't load your data.",
  description = "Something went wrong on our side. Try again in a moment.",
  onRetry,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-danger/30 bg-danger-soft/40 px-6 py-12 text-center">
      <AlertTriangle className="mb-3 size-6 text-danger" aria-hidden />
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      {onRetry && (
        <Button variant="outline" size="sm" className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function OfflineBanner() {
  return (
    <div
      role="status"
      className="flex items-center justify-center gap-2 bg-warning-soft px-4 py-2 text-center text-xs font-medium text-warning"
    >
      <WifiOff className="size-3.5" aria-hidden />
      You're offline. Changes will sync when you're back online.
    </div>
  );
}

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }).map((_, i) => (
        <Skeleton key={i} className="h-14 w-full rounded-lg" />
      ))}
    </div>
  );
}

export function CardSkeleton() {
  return <Skeleton className="h-36 w-full rounded-lg" />;
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 sm:flex sm:flex-wrap sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="truncate text-xl font-semibold sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

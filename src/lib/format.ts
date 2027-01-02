import { format, formatDistanceToNowStrict, isPast, isToday, isTomorrow, parseISO } from "date-fns";
import type { ProjectHealth, TaskPriority, TaskStatus, ProjectStatus } from "@/data/types";

export const statusLabels: Record<TaskStatus, string> = {
  backlog: "Backlog",
  todo: "Todo",
  in_progress: "In Progress",
  in_review: "In Review",
  completed: "Completed",
};

export const statusOrder: TaskStatus[] = [
  "backlog",
  "todo",
  "in_progress",
  "in_review",
  "completed",
];

export const priorityLabels: Record<TaskPriority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
  urgent: "Urgent",
};

export const priorityOrder: TaskPriority[] = ["urgent", "high", "medium", "low"];

export const healthLabels: Record<ProjectHealth, string> = {
  on_track: "On track",
  at_risk: "At risk",
  off_track: "Off track",
};

export function statusClasses(status: TaskStatus) {
  switch (status) {
    case "completed":
      return "bg-success-soft text-success border-success/25";
    case "in_review":
      return "bg-info-soft text-info border-info/25";
    case "in_progress":
      return "bg-brand-soft text-brand border-brand/25";
    case "todo":
      return "bg-muted text-foreground/80 border-border";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

export function priorityClasses(priority: TaskPriority) {
  switch (priority) {
    case "urgent":
      return "bg-danger-soft text-danger border-danger/25";
    case "high":
      return "bg-warning-soft text-warning border-warning/25";
    case "medium":
      return "bg-info-soft text-info border-info/25";
    default:
      return "bg-muted text-muted-foreground border-border";
  }
}

export function healthClasses(health: ProjectHealth) {
  switch (health) {
    case "on_track":
      return "bg-success-soft text-success border-success/25";
    case "at_risk":
      return "bg-warning-soft text-warning border-warning/25";
    default:
      return "bg-danger-soft text-danger border-danger/25";
  }
}

/** Local calendar date as `yyyy-MM-dd` (never use `toISOString()` for dates). */
export function toDateKey(date: Date = new Date()) {
  return format(date, "yyyy-MM-dd");
}

export function formatDate(value?: string | null) {
  if (!value) return "No date";
  return format(parseISO(value), "MMM d, yyyy");
}

export function formatShortDate(value?: string | null) {
  if (!value) return "—";
  const d = parseISO(value);
  if (isToday(d)) return "Today";
  if (isTomorrow(d)) return "Tomorrow";
  return format(d, "MMM d");
}

export function relativeTime(value: string) {
  return `${formatDistanceToNowStrict(parseISO(value))} ago`;
}

export function isRiskyCommitment(c: {
  status: string;
  confidence: number;
  dueDate?: string | null;
}) {
  if (c.status === "met") return false;
  return c.status !== "open" || c.confidence < 60 || Boolean(c.dueDate && c.dueDate < toDateKey());
}

export function isOverdue(dueDate: string | null, status: TaskStatus) {
  if (!dueDate || status === "completed") return false;
  const d = parseISO(dueDate);
  return isPast(d) && !isToday(d);
}

export function bytes(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(0)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export const projectStatusLabels: Record<ProjectStatus, string> = {
  planning: "Planning",
  active: "Active",
  on_hold: "On hold",
  completed: "Completed",
  archived: "Archived",
};

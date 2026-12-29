export type TaskStatus = "backlog" | "todo" | "in_progress" | "in_review" | "completed";
export type TaskPriority = "low" | "medium" | "high" | "urgent";
export type ProjectStatus = "planning" | "active" | "on_hold" | "completed" | "archived";
export type ProjectHealth = "on_track" | "at_risk" | "off_track";
export type Presence = "online" | "away" | "offline";
export type MemberRole = "Owner" | "Admin" | "Member" | "Viewer";

export interface User {
  id: string;
  name: string;
  email: string;
  initials: string;
  role: MemberRole;
  title: string;
  presence: Presence;
  timezone: string;
  color: string;
}

export interface Workspace {
  id: string;
  name: string;
  plan: string;
  initials: string;
}

export interface Milestone {
  id: string;
  title: string;
  date: string;
  done: boolean;
}

export interface Project {
  id: string;
  key: string;
  name: string;
  description: string;
  status: ProjectStatus;
  health: ProjectHealth;
  ownerId: string;
  memberIds: string[];
  startDate: string;
  dueDate: string;
  milestones: Milestone[];
}

export interface Subtask {
  id: string;
  title: string;
  done: boolean;
}

export interface Comment {
  id: string;
  authorId: string;
  body: string;
  createdAt: string;
}

export interface TaskFile {
  id: string;
  name: string;
  type: string;
  size: number;
  uploadedById: string;
  uploadedAt: string;
  projectId: string;
}

export interface Task {
  id: string;
  key: string;
  title: string;
  description: string;
  projectId: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string | null;
  createdById: string;
  startDate: string | null;
  dueDate: string | null;
  estimateHours: number;
  labels: string[];
  subtasks: Subtask[];
  comments: Comment[];
  blockedBy: string[];
  blocks: string[];
  relatedTo: string[];
  recurrence: "none" | "daily" | "weekly" | "monthly" | "custom";
  parentTaskId: string | null;
  attachmentIds: string[];
  updatedAt: string;
  createdAt: string;
}

export interface Activity {
  id: string;
  actorId: string;
  action: string;
  target: string;
  projectId: string | null;
  taskId: string | null;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  type:
    | "assignment"
    | "reassignment"
    | "due"
    | "mention"
    | "milestone"
    | "comment"
    | "completed"
    | "invite"
    | "update";
  actorId: string | null;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
  taskId?: string;
  projectId?: string;
}

export interface NotificationPreferences {
  taskAssignmentEmails: boolean;
  projectInvitationEmails: boolean;
  deadlineReminderEmails: boolean;
  taskUpdateEmails: boolean;
  inAppNotifications: boolean;
}

export interface WorkspaceInvitation {
  id: string;
  workspaceId: string;
  email: string;
  role: MemberRole;
  token: string;
  status: "pending" | "accepted" | "revoked" | "expired";
  expiresAt: string;
  createdAt: string;
}

export interface SavedView {
  id: string;
  name: string;
  filters: {
    status?: TaskStatus[];
    priority?: TaskPriority[];
    assigneeId?: string | "unassigned";
    overdue?: boolean;
    blocked?: boolean;
  };
}

export interface TaskTemplate {
  id: string;
  name: string;
  description: string;
  tasks: { title: string; priority: TaskPriority; estimateHours: number }[];
}

export interface Commitment {
  id: string;
  projectId: string | null;
  title: string;
  ownerId: string | null;
  dueDate: string | null;
  status: "open" | "at_risk" | "met" | "missed";
  confidence: number;
  evidence: string;
  createdAt?: string;
}

export interface Assumption {
  id: string;
  projectId: string | null;
  statement: string;
  ownerId: string | null;
  reviewDate: string | null;
  status: "active" | "validated" | "invalidated";
  impact: "low" | "medium" | "high";
  createdAt?: string;
}

export interface Decision {
  id: string;
  projectId: string | null;
  title: string;
  rationale: string;
  ownerId: string | null;
  reviewDate: string | null;
  decidedAt?: string;
}

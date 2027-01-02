import { toast } from "sonner";
import type {
  Activity,
  AppNotification,
  Assumption,
  Commitment,
  Decision,
  MemberRole,
  NotificationPreferences,
  Project,
  Task,
  TaskFile,
  User,
  Workspace,
  WorkspaceInvitation,
} from "@/data/types";
import { requireSupabase, supabase } from "@/lib/supabase";

const readableError = (message: string) =>
  /Invalid login credentials/i.test(message)
    ? "Email or password is incorrect. If you signed up with Google, use Continue with Google, or choose Login with OTP."
    : /error sending .*(email|link|otp)/i.test(message)
      ? "We couldn't send the email. Wait a few minutes and try again, or use Continue with Google."
      : /already registered/i.test(message)
        ? "An account with this email already exists. Sign in instead."
        : /token has expired|otp.*expired/i.test(message)
          ? "That code has expired. Request a new 6-digit code and try again."
          : /token is invalid|invalid.*otp|invalid token/i.test(message)
            ? "Invalid 6-digit code. Please double-check your inbox and try again."
            : /rate limit|too many requests|for security purposes/i.test(message)
              ? "Too many requests. Please wait a minute before trying again."
              : /signups not allowed/i.test(message)
                ? "No account found for this email. Create an account first."
                : message;

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------

/** Email links (confirmation, magic link) land here so the session is picked up. */
const callbackUrl = () => `${window.location.origin}/auth/callback`;

export async function registerWithApi(input: { name: string; email: string; password: string }) {
  const { data, error } = await requireSupabase().auth.signUp({
    email: input.email,
    password: input.password,
    options: { data: { name: input.name }, emailRedirectTo: callbackUrl() },
  });
  if (error) throw new Error(readableError(error.message));
  if (!data.user) throw new Error("Account creation did not return a user. Please try again.");
  // Supabase returns an empty identities array instead of an error for repeated signups.
  if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw new Error("An account with this email already exists. Sign in instead.");
  }
  return { needsEmailConfirmation: !data.session };
}

export async function loginWithApi(input: { email: string; password: string }) {
  const { error } = await requireSupabase().auth.signInWithPassword(input);
  if (error) throw new Error(readableError(error.message));
}

export async function resendConfirmationEmail(email: string) {
  const { error } = await requireSupabase().auth.resend({
    type: "signup",
    email,
    options: { emailRedirectTo: callbackUrl() },
  });
  if (error) throw new Error(readableError(error.message));
}

export async function updatePassword(password: string) {
  const { error } = await requireSupabase().auth.updateUser({ password });
  if (error) throw new Error(readableError(error.message));
}

async function verifyOtp(email: string, token: string, type: "signup" | "email" | "recovery") {
  const { error } = await requireSupabase().auth.verifyOtp({
    email: email.trim(),
    token: token.trim(),
    type,
  });
  if (error) throw new Error(readableError(error.message));
}

export const verifySignupOtp = (email: string, token: string) => verifyOtp(email, token, "signup");
export const verifyLoginOtp = (email: string, token: string) => verifyOtp(email, token, "email");
export const verifyRecoveryOtp = (email: string, token: string) =>
  verifyOtp(email, token, "recovery");

export async function sendLoginOtp(email: string) {
  const { error } = await requireSupabase().auth.signInWithOtp({
    email: email.trim(),
    options: { shouldCreateUser: false, emailRedirectTo: callbackUrl() },
  });
  if (error) throw new Error(readableError(error.message));
}

export async function sendRecoveryOtp(email: string) {
  const { error } = await requireSupabase().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: `${window.location.origin}/reset-password`,
  });
  if (error) throw new Error(readableError(error.message));
}

export async function signInWithGoogle() {
  const { error } = await requireSupabase().auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: callbackUrl(), queryParams: { prompt: "select_account" } },
  });
  if (error) throw new Error(readableError(error.message));
}

export async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

let signOutRequested = false;

/** True once after the user chose to sign out (as opposed to an expired session). */
export function consumeSignOutRequest() {
  const requested = signOutRequested;
  signOutRequested = false;
  return requested;
}

/** Signs out this browser only. Never throws; failures are reported with a toast. */
export async function signOutWithApi() {
  if (!supabase) return;
  signOutRequested = true;
  try {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) throw error;
  } catch (error) {
    signOutRequested = false;
    toast.error("Couldn't sign out", {
      description: error instanceof Error ? error.message : "Please try again.",
    });
  }
}

export async function acceptWorkspaceInvitation(token: string) {
  const trimmed = token.trim();
  if (!trimmed) throw new Error("Invitation token is missing.");
  const { data, error } = await requireSupabase().rpc("accept_workspace_invitation", {
    p_token: trimmed,
  });
  if (error) throw new Error(readableError(error.message));
  return data as { workspace_id: string; role: string };
}

// ---------------------------------------------------------------------------
// Row mappers
// ---------------------------------------------------------------------------

export type ProfileRow = {
  id: string;
  name?: string | null;
  email?: string | null;
  title?: string | null;
  timezone?: string | null;
};
export type ProjectRow = {
  id: string;
  key: string;
  name: string;
  description: string | null;
  status: Project["status"];
  health: Project["health"];
  owner_id: string | null;
  start_date: string | null;
  due_date: string | null;
};
export type MilestoneRow = {
  id: string;
  project_id: string;
  title: string;
  due_date: string | null;
  done: boolean;
};
export type SubtaskRow = { id: string; title: string; done: boolean; position?: number };
export type CommentRow = { id: string; author_id: string; body: string; created_at: string };
export type TaskRow = {
  id: string;
  task_number?: number | null;
  project_id: string;
  title: string;
  description: string | null;
  status: Task["status"];
  priority: Task["priority"];
  assignee_id: string | null;
  created_by: string;
  start_date: string | null;
  due_date: string | null;
  estimate_hours: number | string | null;
  labels: string[] | null;
  recurrence: Task["recurrence"] | null;
  parent_task_id?: string | null;
  created_at: string;
  updated_at: string;
  task_subtasks?: SubtaskRow[] | null;
  task_comments?: CommentRow[] | null;
};
export type FileRow = {
  id: string;
  name: string;
  content_type: string;
  byte_size: number | string;
  storage_path: string;
  uploaded_by: string;
  created_at: string;
  project_id: string;
  task_id: string | null;
};
export type CommitmentRow = {
  id: string;
  project_id: string | null;
  title: string;
  owner_id: string | null;
  due_date: string | null;
  status: Commitment["status"];
  confidence: number;
  evidence: string | null;
  created_at?: string;
};
export type AssumptionRow = {
  id: string;
  project_id: string | null;
  statement: string;
  owner_id: string | null;
  review_date: string | null;
  status: Assumption["status"];
  impact: Assumption["impact"];
  created_at?: string;
};
export type DecisionRow = {
  id: string;
  project_id: string | null;
  title: string;
  rationale: string | null;
  owner_id: string | null;
  review_date: string | null;
  decided_at?: string;
};
export type InvitationRow = {
  id: string;
  email: string;
  role: MemberRole;
  token: string;
  expires_at: string;
};
export type NotificationRow = {
  id: string;
  type: AppNotification["type"];
  actor_id: string | null;
  title: string;
  message: string;
  created_at: string;
  is_read: boolean;
  task_id: string | null;
  project_id: string | null;
};
type ActivityRow = {
  id: string;
  actor_id: string | null;
  action: string;
  target: string;
  project_id: string | null;
  task_id: string | null;
  created_at: string;
};

export const initialsFor = (name: string) =>
  name
    .split(/\s+/)
    .map((part) => part[0] ?? "")
    .join("")
    .slice(0, 2)
    .toUpperCase() || "?";

const avatarColors = [
  "bg-info-soft text-info",
  "bg-success-soft text-success",
  "bg-warning-soft text-warning",
  "bg-danger-soft text-danger",
  "bg-brand-soft text-brand",
];

const userFromMember = (
  profile: ProfileRow,
  role: MemberRole,
  self: { id: string; email: string },
): User => {
  const isSelf = profile.id === self.id;
  const email = profile.email || (isSelf ? self.email : "");
  const name = profile.name || email.split("@")[0] || "User";
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  const hash = [...profile.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return {
    id: profile.id,
    name,
    email,
    initials: initialsFor(name),
    role,
    title: profile.title || "Team member",
    presence: isSelf ? "online" : "offline",
    timezone:
      isSelf && (!profile.timezone || profile.timezone === "UTC")
        ? localZone
        : profile.timezone || "UTC",
    color: isSelf
      ? "bg-brand text-brand-foreground"
      : (avatarColors[hash % avatarColors.length] ?? "bg-brand-soft text-brand"),
  };
};

export const projectFromRow = (row: ProjectRow): Project => ({
  id: row.id,
  key: row.key,
  name: row.name,
  description: row.description ?? "",
  status: row.status,
  health: row.health,
  ownerId: row.owner_id ?? "",
  memberIds: [],
  startDate: row.start_date ?? "",
  dueDate: row.due_date ?? "",
  milestones: [],
});

export const milestoneFromRow = (row: MilestoneRow) => ({
  id: row.id,
  title: row.title,
  date: row.due_date ?? "",
  done: Boolean(row.done),
});

export const taskKey = (projectKey: string | undefined, num: number | undefined, id: string) =>
  projectKey && num ? `${projectKey}-${num}` : id.slice(0, 8).toUpperCase();

export const taskFromRow = (row: TaskRow, projectKey?: string): Task => {
  const num = row.task_number ?? undefined;
  return {
    id: row.id,
    ...(num !== undefined ? { number: num } : {}),
    key: taskKey(projectKey, num, row.id),
    title: row.title,
    description: row.description ?? "",
    projectId: row.project_id,
    status: row.status,
    priority: row.priority,
    assigneeId: row.assignee_id,
    createdById: row.created_by,
    startDate: row.start_date ?? null,
    dueDate: row.due_date,
    estimateHours: Number(row.estimate_hours ?? 0),
    labels: Array.isArray(row.labels) ? row.labels : [],
    subtasks: [...(row.task_subtasks ?? [])]
      .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      .map((s) => ({ id: s.id, title: s.title, done: Boolean(s.done) })),
    comments: [...(row.task_comments ?? [])]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((c) => ({ id: c.id, authorId: c.author_id, body: c.body, createdAt: c.created_at })),
    blockedBy: [],
    blocks: [],
    relatedTo: [],
    recurrence: row.recurrence ?? "none",
    parentTaskId: row.parent_task_id ?? null,
    attachmentIds: [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

const fileTypes: Record<string, string> = {
  pdf: "PDF",
  png: "Image",
  jpg: "Image",
  jpeg: "Image",
  gif: "Image",
  webp: "Image",
  csv: "CSV",
  xlsx: "Spreadsheet",
  md: "Markdown",
  docx: "Document",
  fig: "Figma",
};

export const fileFromRow = (row: FileRow): TaskFile => ({
  id: row.id,
  name: row.name,
  type: fileTypes[row.name.split(".").pop()?.toLowerCase() ?? ""] ?? "Document",
  size: Number(row.byte_size),
  uploadedById: row.uploaded_by,
  uploadedAt: row.created_at,
  projectId: row.project_id,
  taskId: row.task_id,
  storagePath: row.storage_path,
});

export const commitmentFromRow = (row: CommitmentRow): Commitment => ({
  id: row.id,
  projectId: row.project_id,
  title: row.title,
  ownerId: row.owner_id,
  dueDate: row.due_date,
  status: row.status,
  confidence: row.confidence,
  evidence: row.evidence ?? "",
  ...(row.created_at ? { createdAt: row.created_at } : {}),
});
export const assumptionFromRow = (row: AssumptionRow): Assumption => ({
  id: row.id,
  projectId: row.project_id,
  statement: row.statement,
  ownerId: row.owner_id,
  reviewDate: row.review_date,
  status: row.status,
  impact: row.impact,
  ...(row.created_at ? { createdAt: row.created_at } : {}),
});
export const decisionFromRow = (row: DecisionRow): Decision => ({
  id: row.id,
  projectId: row.project_id,
  title: row.title,
  rationale: row.rationale ?? "",
  ownerId: row.owner_id,
  reviewDate: row.review_date,
  ...(row.decided_at ? { decidedAt: row.decided_at } : {}),
});
export const invitationFromRow = (row: InvitationRow): WorkspaceInvitation => ({
  id: row.id,
  email: row.email,
  role: row.role,
  token: row.token,
  expiresAt: row.expires_at,
});
export const notificationFromRow = (row: NotificationRow): AppNotification => ({
  id: row.id,
  type: row.type,
  actorId: row.actor_id,
  title: row.title,
  body: row.message,
  createdAt: row.created_at,
  read: row.is_read,
  ...(row.task_id ? { taskId: row.task_id } : {}),
  ...(row.project_id ? { projectId: row.project_id } : {}),
});

export const preferenceColumns: Record<keyof NotificationPreferences, string> = {
  taskAssignmentEmails: "task_assignment_emails",
  projectInvitationEmails: "project_invitation_emails",
  deadlineReminderEmails: "deadline_reminder_emails",
  taskUpdateEmails: "task_update_emails",
  commentEmails: "comment_emails",
  inAppNotifications: "in_app_notifications",
};

// ---------------------------------------------------------------------------
// Loading
// ---------------------------------------------------------------------------

type QueryResult = { data: unknown; error: { message: string; code?: string } | null };

async function required<T>(query: PromiseLike<QueryResult>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

/** For tables added by later migrations: a missing table or column never fails the load. */
async function optional<T>(query: PromiseLike<QueryResult>, onFailure: () => void): Promise<T[]> {
  try {
    const { data, error } = await query;
    if (!error) return (data ?? []) as T[];
    if (!["42P01", "42703", "PGRST200", "PGRST204", "PGRST205"].includes(error.code ?? "")) {
      onFailure();
    }
  } catch {
    onFailure();
  }
  return [];
}

type MembershipRow = {
  workspace_id: string;
  role: MemberRole;
  workspaces: { name: string; plan: string } | { name: string; plan: string }[] | null;
};
type MemberRow = {
  user_id: string;
  role: MemberRole;
  profiles: ProfileRow | ProfileRow[] | null;
};

export async function loadWorkspaceData(
  self: { id: string; email: string },
  preferredWorkspaceId: string | null,
) {
  const client = requireSupabase();
  const memberships = await required<MembershipRow>(
    client
      .from("workspace_members")
      .select("workspace_id, role, workspaces(name, plan)")
      .eq("user_id", self.id)
      .order("joined_at", { ascending: true }),
  );
  const workspaces: Workspace[] = memberships.map((m) => {
    const info = Array.isArray(m.workspaces) ? m.workspaces[0] : m.workspaces;
    const name = info?.name ?? "My workspace";
    return {
      id: m.workspace_id,
      name,
      plan: info?.plan ?? "free",
      initials: name.slice(0, 2).toUpperCase(),
      role: m.role,
    };
  });
  // Fall back to the most recently joined workspace (a freshly accepted invite).
  const active =
    workspaces.find((w) => w.id === preferredWorkspaceId) ?? workspaces[workspaces.length - 1];
  if (!active) throw new Error("Your workspace is still being created. Try again in a moment.");
  const ws = active.id;
  const isAdmin = active.role === "Owner" || active.role === "Admin";

  let partial = false;
  const failed = () => {
    partial = true;
  };

  const [
    members,
    projectRows,
    taskRows,
    milestones,
    invitations,
    activities,
    files,
    commitments,
    assumptions,
    decisions,
  ] = await Promise.all([
    required<MemberRow>(
      client
        .from("workspace_members")
        .select("user_id, role, profiles(*)")
        .eq("workspace_id", ws)
        .order("joined_at", { ascending: true }),
    ),
    required<ProjectRow>(
      client
        .from("projects")
        .select("*")
        .eq("workspace_id", ws)
        .order("created_at", { ascending: false }),
    ),
    required<TaskRow>(
      client
        .from("tasks")
        .select(
          "*, task_subtasks(id, title, done, position), task_comments(id, author_id, body, created_at)",
        )
        .eq("workspace_id", ws)
        .order("created_at", { ascending: false }),
    ),
    optional<MilestoneRow>(
      client
        .from("project_milestones")
        .select("id, project_id, title, due_date, done, projects!inner(workspace_id)")
        .eq("projects.workspace_id", ws)
        .order("position", { ascending: true }),
      failed,
    ),
    isAdmin
      ? optional<InvitationRow>(
          client
            .from("workspace_invitations")
            .select("id, email, role, token, expires_at")
            .eq("workspace_id", ws)
            .eq("status", "pending")
            .gt("expires_at", new Date().toISOString())
            .order("created_at", { ascending: false }),
          failed,
        )
      : Promise.resolve<InvitationRow[]>([]),
    optional<ActivityRow>(
      client
        .from("activities")
        .select("id, actor_id, action, target, project_id, task_id, created_at")
        .eq("workspace_id", ws)
        .order("created_at", { ascending: false })
        .limit(100),
      failed,
    ),
    optional<FileRow>(
      client
        .from("task_files")
        .select("*")
        .eq("workspace_id", ws)
        .order("created_at", { ascending: false }),
      failed,
    ),
    optional<CommitmentRow>(
      client
        .from("commitments")
        .select("*")
        .eq("workspace_id", ws)
        .order("created_at", { ascending: false }),
      failed,
    ),
    optional<AssumptionRow>(
      client
        .from("assumptions")
        .select("*")
        .eq("workspace_id", ws)
        .order("created_at", { ascending: false }),
      failed,
    ),
    optional<DecisionRow>(
      client
        .from("decisions")
        .select("*")
        .eq("workspace_id", ws)
        .order("decided_at", { ascending: false }),
      failed,
    ),
  ]);

  const projects = projectRows.map(projectFromRow).map((project) => ({
    ...project,
    milestones: milestones.filter((m) => m.project_id === project.id).map(milestoneFromRow),
  }));
  const users = members.map((m) => {
    const profile = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
    return userFromMember(profile ?? { id: m.user_id }, m.role, self);
  });
  const ownRow = members.find((m) => m.user_id === self.id)?.profiles;
  const own = Array.isArray(ownRow) ? ownRow[0] : ownRow;
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (own && zone && zone !== "UTC" && (!own.timezone || own.timezone === "UTC")) {
    void client
      .from("profiles")
      .update({ timezone: zone })
      .eq("id", self.id)
      .then(() => {});
  }

  // The signed-in user is always first.
  users.sort((a, b) => Number(b.id === self.id) - Number(a.id === self.id));

  return {
    workspaces,
    workspaceId: ws,
    users,
    projects,
    // Someone who has left the workspace counts as unassigned everywhere.
    tasks: taskRows
      .map((row) => taskFromRow(row))
      .map((task) =>
        task.assigneeId && !users.some((u) => u.id === task.assigneeId)
          ? { ...task, assigneeId: null }
          : task,
      ),
    invitations: invitations.map(invitationFromRow),
    activities: activities.map((row): Activity => ({
      id: row.id,
      actorId: row.actor_id ?? "",
      action: row.action,
      target: row.target,
      projectId: row.project_id,
      taskId: row.task_id,
      createdAt: row.created_at,
    })),
    files: files.map(fileFromRow),
    commitments: commitments.map(commitmentFromRow),
    assumptions: assumptions.map(assumptionFromRow),
    decisions: decisions.map(decisionFromRow),
    partial,
  };
}

export async function loadNotifications(userId: string) {
  const client = requireSupabase();
  const [notifications, preferences] = await Promise.all([
    client
      .from("notifications")
      .select("id, type, actor_id, title, message, created_at, is_read, task_id, project_id")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50),
    client.from("notification_preferences").select("*").eq("user_id", userId).maybeSingle(),
  ]);
  const row = preferences.data as Record<string, unknown> | null;
  return {
    notifications: ((notifications.data ?? []) as NotificationRow[]).map(notificationFromRow),
    preferences: row
      ? (Object.fromEntries(
          Object.entries(preferenceColumns).map(([key, column]) => [key, Boolean(row[column])]),
        ) as unknown as NotificationPreferences)
      : null,
  };
}

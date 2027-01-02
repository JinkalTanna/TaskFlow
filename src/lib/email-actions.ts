import { createServerFn } from "@tanstack/react-start";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  commentEmail,
  loginEmail,
  projectInviteEmail,
  taskAssignedEmail,
  taskUpdatedEmail,
  testEmail,
  welcomeEmail,
} from "@/lib/email-templates";
import type { EmailDeliveryResult } from "@/lib/email.server";

// Security: the browser only sends its access token and record ids. Recipients, names,
// titles and links are always read from the database (through the caller's RLS client)
// or from server environment variables.

function getServerSupabaseConfig() {
  const url =
    process.env["VITE_SUPABASE_URL"] ||
    process.env["NEXT_PUBLIC_SUPABASE_URL"] ||
    process.env["SUPABASE_URL"];
  const key =
    process.env["VITE_SUPABASE_PUBLISHABLE_KEY"] ||
    process.env["NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"] ||
    process.env["NEXT_PUBLIC_SUPABASE_ANON_KEY"] ||
    process.env["SUPABASE_PUBLISHABLE_KEY"] ||
    process.env["SUPABASE_ANON_KEY"];
  return { url, key };
}

async function authenticate(accessToken: string) {
  const { url, key } = getServerSupabaseConfig();
  if (!url || !key) {
    throw new Error("Supabase environment variables are missing on the server.");
  }

  const client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  });

  const { data: auth, error: authError } = await client.auth.getUser(accessToken);
  if (authError || !auth.user) {
    throw new Error("Unauthorized: invalid or expired session.");
  }

  return { client, user: auth.user };
}

// Per-user sliding window. In memory, so the limit applies per server instance.
const recentSends = new Map<string, number[]>();

function withinRateLimit(key: string, limit: number, windowMs: number): boolean {
  const now = Date.now();
  const hits = (recentSends.get(key) ?? []).filter((time) => now - time < windowMs);
  const allowed = hits.length < limit;
  if (allowed) hits.push(now);
  recentSends.set(key, hits);
  return allowed;
}

const MINUTE = 60_000;

function skipped(errorMessage?: string): EmailDeliveryResult {
  return {
    status: "skipped",
    provider: "resend",
    ...(errorMessage ? { errorMessage } : {}),
  };
}

const rateLimited = () => skipped("Too many emails in a short time. Please try again later.");

/** The workspace the user owns, used to log emails that are not tied to a task or invitation. */
async function ownWorkspaceId(client: SupabaseClient, userId: string): Promise<string | null> {
  const { data, error } = await client
    .from("workspace_members")
    .select("workspace_id")
    .eq("user_id", userId)
    .eq("role", "Owner")
    .order("joined_at")
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.workspace_id as string | undefined) ?? null;
}

async function profileName(client: SupabaseClient, userId: string): Promise<string | null> {
  const { data } = await client.from("profiles").select("name").eq("id", userId).maybeSingle();
  return (data?.name as string | undefined)?.trim() || null;
}

async function logEmailEvent(
  client: SupabaseClient,
  event: EmailDeliveryResult & {
    workspaceId: string | null;
    recipient: string;
    kind:
      | "welcome"
      | "login"
      | "comment"
      | "task_assigned"
      | "task_reassigned"
      | "task_updated"
      | "task_completed"
      | "project_invite"
      | "test";
    subject: string;
  },
) {
  if (!event.workspaceId) return;
  const { error } = await client.from("email_events").insert({
    workspace_id: event.workspaceId,
    recipient: event.recipient,
    kind: event.kind,
    subject: event.subject,
    status: event.status,
    provider: event.provider,
    provider_id: event.providerId ?? null,
    error_message: event.errorMessage ?? null,
  });
  if (error) console.error("Could not log email event:", error.message);
}

/**
 * Reserves one email against the daily limits; a key also makes it send only once.
 * `ifUnavailable` applies while the migration that adds claim_email is not there yet.
 */
async function claimEmail(
  client: SupabaseClient,
  key: string | null,
  ifUnavailable: boolean,
): Promise<boolean> {
  const { data, error } = await client.rpc("claim_email", { p_key: key });
  if (error) {
    console.error("claim_email failed:", error.message);
    return ifUnavailable && ["PGRST202", "42883"].includes(error.code);
  }
  return data === true;
}

const accessToken = z.string().min(10);

const tokenSchema = z.object({ accessToken });

const taskNotificationSchema = z.object({
  accessToken,
  taskId: z.string().uuid(),
  type: z.enum(["task_assigned", "task_reassigned", "task_updated", "task_completed"]),
});

const projectInviteSchema = z.object({
  accessToken,
  invitationId: z.string().uuid(),
});

export const getEmailStatusFn = createServerFn({ method: "GET" }).handler(async () => {
  const { getEmailProviderConfig } = await import("@/lib/email.server");
  const config = getEmailProviderConfig();
  return {
    configured: config.configured,
    provider: config.smtp ? "smtp" : "resend",
    apiKeyConfigured: Boolean(config.smtp || config.apiKey),
    fromConfigured: Boolean(config.smtp || config.from),
  };
});

export const sendTestEmailFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => tokenSchema.parse(data))
  .handler(async ({ data }) => {
    const { getEmailProviderConfig, sendTransactionalEmail } = await import("@/lib/email.server");
    const { client, user } = await authenticate(data.accessToken);
    const recipient = user.email;
    if (!recipient) throw new Error("Your account does not have an email address.");
    if (!withinRateLimit(`test:${user.id}`, 5, 10 * MINUTE)) return rateLimited();

    const recipientName =
      (await profileName(client, user.id)) ?? recipient.split("@")[0] ?? "there";
    const rendered = testEmail({ recipientName, appUrl: getEmailProviderConfig().appUrl });
    if (!(await claimEmail(client, null, true))) return rateLimited();
    const result = await sendTransactionalEmail({ to: recipient, ...rendered });

    await logEmailEvent(client, {
      workspaceId: await ownWorkspaceId(client, user.id),
      recipient,
      kind: "test",
      subject: rendered.subject,
      ...result,
    });

    return result;
  });

export const sendWelcomeEmailFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => tokenSchema.parse(data))
  .handler(async ({ data }) => {
    const { getEmailProviderConfig, sendTransactionalEmail } = await import("@/lib/email.server");
    const { client, user } = await authenticate(data.accessToken);
    const recipient = user.email;
    if (!recipient) return skipped();

    // One welcome email per account.
    const { data: existing, error } = await client
      .from("email_events")
      .select("id")
      .eq("recipient", recipient)
      .eq("kind", "welcome")
      .eq("status", "sent")
      .limit(1);
    if (error) throw new Error(error.message);
    if (existing.length > 0) return skipped();
    // The client can call this several times during one sign-in.
    if (!withinRateLimit(`welcome:${user.id}`, 1, 5 * MINUTE)) return skipped();

    const name = (await profileName(client, user.id)) ?? recipient.split("@")[0] ?? "there";
    const rendered = welcomeEmail({ name, appUrl: getEmailProviderConfig().appUrl });
    if (!(await claimEmail(client, null, true))) return rateLimited();
    const result = await sendTransactionalEmail({ to: recipient, ...rendered });

    if (result.status !== "skipped") {
      await logEmailEvent(client, {
        workspaceId: await ownWorkspaceId(client, user.id),
        recipient,
        kind: "welcome",
        subject: rendered.subject,
        ...result,
      });
    }

    return result;
  });

export const sendTaskNotificationEmailFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => taskNotificationSchema.parse(data))
  .handler(async ({ data }) => {
    const { getEmailProviderConfig, sendTransactionalEmail } = await import("@/lib/email.server");
    const { client, user } = await authenticate(data.accessToken);

    const { data: task, error: taskError } = await client
      .from("tasks")
      .select("id, workspace_id, title, status, assignee_id, projects(name)")
      .eq("id", data.taskId)
      .maybeSingle();
    if (taskError) throw new Error(taskError.message);
    if (!task) return skipped("Task not found.");

    const assigneeId = task.assignee_id as string | null;
    if (!assigneeId || assigneeId === user.id) return skipped();

    // Both people must belong to the task's workspace, and read-only members cannot send.
    const { data: members, error: memberError } = await client
      .from("workspace_members")
      .select("user_id, role")
      .eq("workspace_id", task.workspace_id)
      .in("user_id", [user.id, assigneeId]);
    if (memberError) throw new Error(memberError.message);
    const caller = members.find((member) => member.user_id === user.id);
    if (!caller || caller.role === "Viewer") return skipped();
    if (!members.some((member) => member.user_id === assigneeId)) return skipped();

    const { data: wanted, error: preferenceError } = await client.rpc("wants_email", {
      p_user: assigneeId,
      p_kind: data.type,
    });
    // PGRST202 / 42883: the function does not exist yet (migration not applied).
    if (preferenceError) {
      if (!["PGRST202", "42883"].includes(preferenceError.code)) {
        throw new Error(preferenceError.message);
      }
      // Preferences can't be read, so send only assignment emails (on by default).
      if (data.type === "task_updated" || data.type === "task_completed") return skipped();
    }
    if (wanted === false) return skipped("The assignee turned off these emails.");

    const { data: profile, error: profileError } = await client
      .from("profiles")
      .select("name, email")
      .eq("id", assigneeId)
      .maybeSingle();
    if (profileError) throw new Error(profileError.message);
    const recipient = (profile?.email as string | null | undefined)?.trim();
    if (!recipient) return skipped("Assignee has no email address recorded in profiles.");
    if (!withinRateLimit(`task:${user.id}`, 30, 10 * MINUTE)) return rateLimited();

    const project = (Array.isArray(task.projects) ? task.projects[0] : task.projects) as
      { name?: string } | null | undefined;
    const details = {
      recipientName: (profile?.name as string | undefined) ?? recipient.split("@")[0] ?? "there",
      taskId: task.id as string,
      taskTitle: task.title as string,
      status: task.status as string,
      projectName: project?.name,
      appUrl: getEmailProviderConfig().appUrl,
    };
    const rendered =
      data.type === "task_assigned" || data.type === "task_reassigned"
        ? taskAssignedEmail({ ...details, reassigned: data.type === "task_reassigned" })
        : taskUpdatedEmail({ ...details, completed: data.type === "task_completed" });
    if (!(await claimEmail(client, null, true))) return rateLimited();

    const result = await sendTransactionalEmail({ to: recipient, ...rendered });

    await logEmailEvent(client, {
      workspaceId: task.workspace_id as string,
      recipient,
      kind: data.type,
      subject: rendered.subject,
      ...result,
    });

    return result;
  });

export const sendProjectInviteEmailFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => projectInviteSchema.parse(data))
  .handler(async ({ data }) => {
    const { getEmailProviderConfig, sendTransactionalEmail } = await import("@/lib/email.server");
    const { client, user } = await authenticate(data.accessToken);

    const { data: invitation, error } = await client
      .from("workspace_invitations")
      .select("workspace_id, email, role, token, status, invited_by, expires_at, workspaces(name)")
      .eq("id", data.invitationId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (
      !invitation ||
      invitation.invited_by !== user.id ||
      invitation.status !== "pending" ||
      new Date(invitation.expires_at as string).getTime() < Date.now()
    ) {
      return skipped("This invitation is no longer pending or was not created by you.");
    }
    if (!withinRateLimit(`invite:${user.id}`, 20, 60 * MINUTE)) return rateLimited();

    const recipient = (invitation.email as string).trim().toLowerCase();
    const workspace = (
      Array.isArray(invitation.workspaces) ? invitation.workspaces[0] : invitation.workspaces
    ) as { name?: string } | null | undefined;
    const baseUrl = getEmailProviderConfig().appUrl;
    const rendered = projectInviteEmail({
      recipientName: recipient.split("@")[0] ?? "there",
      inviterName:
        (await profileName(client, user.id)) ?? user.email?.split("@")[0] ?? "A teammate",
      workspaceName: workspace?.name ?? "a TaskFlow workspace",
      role: invitation.role as string,
      acceptUrl: `${baseUrl}/invite/${encodeURIComponent(invitation.token as string)}`,
    });
    if (!(await claimEmail(client, null, true))) return rateLimited();

    const result = await sendTransactionalEmail({ to: recipient, ...rendered });

    await logEmailEvent(client, {
      workspaceId: invitation.workspace_id as string,
      recipient,
      kind: "project_invite",
      subject: rendered.subject,
      ...result,
    });

    return result;
  });

/** "New sign-in" email: once per real sign-in, not on reloads or token refreshes. */
export const sendLoginEmailFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => tokenSchema.parse(data))
  .handler(async ({ data }) => {
    const { getEmailProviderConfig, sendTransactionalEmail } = await import("@/lib/email.server");
    const { client, user } = await authenticate(data.accessToken);
    const recipient = user.email;
    const signedInAt = user.last_sign_in_at ? Date.parse(user.last_sign_in_at) : NaN;
    if (!recipient || !(Date.now() - signedInAt < 10 * MINUTE)) return skipped();
    if (!getEmailProviderConfig().configured) return skipped();
    if (!(await claimEmail(client, `login:${signedInAt}`, false))) return skipped();

    const name = (await profileName(client, user.id)) ?? recipient.split("@")[0] ?? "there";
    const when = `${new Date(signedInAt).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    })} IST`;
    const rendered = loginEmail({ name, when, appUrl: getEmailProviderConfig().appUrl });
    const result = await sendTransactionalEmail({ to: recipient, ...rendered });

    await logEmailEvent(client, {
      workspaceId: await ownWorkspaceId(client, user.id),
      recipient,
      kind: "login",
      subject: rendered.subject,
      ...result,
    });

    return result;
  });

const commentSchema = z.object({ accessToken, commentId: z.string().uuid() });

/** Emails the task's assignee and creator about a comment, never its author. */
export const sendCommentEmailFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => commentSchema.parse(data))
  .handler(async ({ data }) => {
    const { getEmailProviderConfig, sendTransactionalEmail } = await import("@/lib/email.server");
    const { client, user } = await authenticate(data.accessToken);

    const { data: comment, error } = await client
      .from("task_comments")
      .select(
        "id, body, author_id, created_at, tasks(id, workspace_id, title, assignee_id, created_by)",
      )
      .eq("id", data.commentId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (
      !comment ||
      comment.author_id !== user.id ||
      Date.now() - Date.parse(comment.created_at as string) > 10 * MINUTE
    ) {
      return skipped();
    }
    const task = (Array.isArray(comment.tasks) ? comment.tasks[0] : comment.tasks) as
      | {
          id: string;
          workspace_id: string;
          title: string;
          assignee_id: string | null;
          created_by: string | null;
        }
      | null
      | undefined;
    if (!task) return skipped();

    const others = [...new Set([task.assignee_id, task.created_by])].filter(
      (id): id is string => Boolean(id) && id !== user.id,
    );
    if (!others.length || !getEmailProviderConfig().configured) return skipped();

    // Only people who are still in the task's workspace.
    const { data: members, error: memberError } = await client
      .from("workspace_members")
      .select("user_id")
      .eq("workspace_id", task.workspace_id)
      .in("user_id", others);
    if (memberError) throw new Error(memberError.message);

    const authorName = (await profileName(client, user.id)) ?? "A teammate";
    for (const member of members) {
      const recipientId = member.user_id as string;
      const { data: wanted } = await client.rpc("wants_email", {
        p_user: recipientId,
        p_kind: "comment",
      });
      if (wanted === false) continue;
      const { data: profile } = await client
        .from("profiles")
        .select("name, email")
        .eq("id", recipientId)
        .maybeSingle();
      const recipient = (profile?.email as string | null | undefined)?.trim();
      if (!recipient) continue;
      if (!(await claimEmail(client, `comment:${comment.id}:${recipientId}`, false))) continue;

      const rendered = commentEmail({
        recipientName: (profile?.name as string | undefined) ?? "there",
        authorName,
        taskTitle: task.title,
        comment: (comment.body as string).slice(0, 1000),
        taskId: task.id,
        appUrl: getEmailProviderConfig().appUrl,
      });
      const result = await sendTransactionalEmail({ to: recipient, ...rendered });
      await logEmailEvent(client, {
        workspaceId: task.workspace_id,
        recipient,
        kind: "comment",
        subject: rendered.subject,
        ...result,
      });
    }
    return skipped();
  });

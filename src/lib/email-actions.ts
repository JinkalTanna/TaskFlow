import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import {
  taskAssignedEmail,
  taskUpdatedEmail,
  testEmail,
  welcomeEmail,
} from "@/lib/email-templates";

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

async function authenticateAndGetContext(accessToken: string) {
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

  const { data: membership, error: memberError } = await client
    .from("workspace_members")
    .select("workspace_id")
    .eq("user_id", auth.user.id)
    .limit(1)
    .maybeSingle();

  if (memberError) {
    throw new Error(memberError.message);
  }

  return {
    client,
    user: auth.user,
    workspaceId: membership?.workspace_id ?? null,
  };
}

async function logEmailEvent(
  client: Awaited<ReturnType<typeof authenticateAndGetContext>>["client"],
  event: {
    workspaceId: string | null;
    recipient: string;
    kind: "welcome" | "task_assigned" | "task_updated" | "password_reset" | "test";
    subject: string;
    status: "sent" | "skipped" | "failed";
    provider: string;
    providerId?: string;
    errorMessage?: string;
  },
) {
  if (!event.workspaceId) return;
  await client.from("email_events").insert({
    workspace_id: event.workspaceId,
    recipient: event.recipient,
    kind: event.kind,
    subject: event.subject,
    status: event.status,
    provider: event.provider,
    provider_id: event.providerId ?? null,
    error_message: event.errorMessage ?? null,
  });
}

const tokenSchema = z.object({
  accessToken: z.string().min(10),
  appUrl: z.string().url().optional(),
});

const taskNotificationSchema = z.object({
  accessToken: z.string().min(10),
  type: z.enum(["task_assigned", "task_updated"]),
  assigneeId: z.string().uuid(),
  taskTitle: z.string().min(1).max(500),
  status: z.string().optional(),
  projectName: z.string().optional(),
  appUrl: z.string().url().optional(),
});

const projectInviteSchema = z.object({
  accessToken: z.string().min(10),
  recipientEmail: z.string().email(),
  recipientName: z.string().optional(),
  workspaceName: z.string().min(1).max(200).optional(),
  role: z.string().min(1).max(50).optional(),
  inviteToken: z.string().min(1).optional(),
  appUrl: z.string().url().optional(),
});

export const getEmailStatusFn = createServerFn({ method: "GET" }).handler(async () => {
  const { getEmailProviderConfig } = await import("@/lib/email.server");
  const config = getEmailProviderConfig();
  return {
    configured: config.configured,
    provider: "resend" as const,
    apiKeyConfigured: Boolean(config.apiKey),
    fromConfigured: Boolean(config.from),
  };
});

export const sendTestEmailFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => tokenSchema.parse(data))
  .handler(async ({ data }) => {
    const { getEmailProviderConfig, sendTransactionalEmail } = await import("@/lib/email.server");
    const { client, user, workspaceId } = await authenticateAndGetContext(data.accessToken);
    const recipient = user.email;
    if (!recipient) throw new Error("Your account does not have an email address.");

    const recipientName = String(user.user_metadata["name"] ?? recipient.split("@")[0] ?? "there");
    const appUrl = data.appUrl ?? getEmailProviderConfig().appUrl;
    const rendered = testEmail({ recipientName, appUrl });
    const result = await sendTransactionalEmail({
      to: recipient,
      ...rendered,
    });

    await logEmailEvent(client, {
      workspaceId,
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
    const { client, user, workspaceId } = await authenticateAndGetContext(data.accessToken);
    const recipient = user.email;
    if (!recipient) return { status: "skipped" as const, provider: "resend" as const };

    // Avoid sending duplicate welcome emails for the same user/workspace.
    if (workspaceId) {
      const { data: existing } = await client
        .from("email_events")
        .select("id")
        .eq("workspace_id", workspaceId)
        .eq("recipient", recipient)
        .eq("kind", "welcome")
        .in("status", ["sent", "skipped"])
        .limit(1)
        .maybeSingle();
      if (existing) return { status: "skipped" as const, provider: "resend" as const };
    }

    const name = String(user.user_metadata["name"] ?? recipient.split("@")[0] ?? "there");
    const appUrl = data.appUrl ?? getEmailProviderConfig().appUrl;
    const rendered = welcomeEmail({ name, appUrl });
    const result = await sendTransactionalEmail({
      to: recipient,
      ...rendered,
    });

    await logEmailEvent(client, {
      workspaceId,
      recipient,
      kind: "welcome",
      subject: rendered.subject,
      ...result,
    });

    return result;
  });

export const sendTaskNotificationEmailFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => taskNotificationSchema.parse(data))
  .handler(async ({ data }) => {
    const { getEmailProviderConfig, sendTransactionalEmail } = await import("@/lib/email.server");
    const { client, user, workspaceId } = await authenticateAndGetContext(data.accessToken);
    if (!workspaceId || data.assigneeId === user.id) {
      return { status: "skipped" as const, provider: "resend" as const };
    }

    const { data: profile } = await client
      .from("profiles")
      .select("name, email")
      .eq("id", data.assigneeId)
      .maybeSingle();

    const recipient = typeof profile?.email === "string" ? profile.email.trim() : "";
    if (!recipient) {
      return {
        status: "skipped" as const,
        provider: "resend" as const,
        errorMessage: "Assignee has no email address recorded in profiles.",
      };
    }

    const recipientName = String(profile?.name ?? recipient.split("@")[0] ?? "there");
    const appUrl = data.appUrl ?? getEmailProviderConfig().appUrl;
    const rendered =
      data.type === "task_assigned"
        ? taskAssignedEmail({
            recipientName,
            taskTitle: data.taskTitle,
            status: data.status,
            projectName: data.projectName,
            appUrl,
          })
        : taskUpdatedEmail({
            recipientName,
            taskTitle: data.taskTitle,
            status: data.status,
            projectName: data.projectName,
            appUrl,
          });

    const result = await sendTransactionalEmail({
      to: recipient,
      ...rendered,
    });

    await logEmailEvent(client, {
      workspaceId,
      recipient,
      kind: data.type,
      subject: rendered.subject,
      ...result,
    });

    return result;
  });

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export const sendProjectInviteEmailFn = createServerFn({ method: "POST" })
  .validator((data: unknown) => projectInviteSchema.parse(data))
  .handler(async ({ data }) => {
    const { getEmailProviderConfig, sendTransactionalEmail } = await import("@/lib/email.server");
    const { user, workspaceId } = await authenticateAndGetContext(data.accessToken);
    if (!workspaceId) {
      return { status: "skipped" as const, provider: "resend" as const };
    }

    const recipient = data.recipientEmail.trim().toLowerCase();
    const inviterName = String(
      user.user_metadata["name"] ?? user.email?.split("@")[0] ?? "A teammate",
    );
    const workspaceLabel = data.workspaceName?.trim() || "a TaskFlow workspace";
    const roleLabel = data.role?.trim() || "Member";
    const baseUrl = (data.appUrl ?? getEmailProviderConfig().appUrl).replace(/\/$/, "");
    const acceptUrl = data.inviteToken
      ? `${baseUrl}/invite/${encodeURIComponent(data.inviteToken)}`
      : `${baseUrl}/login`;
    const greetingName = data.recipientName?.trim() || recipient.split("@")[0] || "there";

    const subject = `${inviterName} invited you to ${workspaceLabel} on TaskFlow`;
    const text = `Hi ${greetingName},\n\n${inviterName} invited you to join ${workspaceLabel} as ${roleLabel}.\n\nAccept invitation: ${acceptUrl}\n`;
    const html = `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background-color:#f8f5ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1c1917;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e7e5e4;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;font-weight:700;color:#1c1917;">You're invited to ${escapeHtml(workspaceLabel)}</h1>
                <p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#44403c;">Hi ${escapeHtml(greetingName)}, <strong>${escapeHtml(inviterName)}</strong> invited you to collaborate in <strong>${escapeHtml(workspaceLabel)}</strong> as <strong>${escapeHtml(roleLabel)}</strong>.</p>
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:20px;">
                  <tr>
                    <td style="border-radius:10px;background-color:#d97706;">
                      <a href="${escapeHtml(acceptUrl)}" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;">Accept invitation</a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;

    // Note: email_events CHECK constraint currently allows
    // ('welcome', 'task_assigned', 'task_updated', 'password_reset', 'test'),
    // so we send directly without inserting an unsupported kind.
    return sendTransactionalEmail({ to: recipient, subject, html, text });
  });

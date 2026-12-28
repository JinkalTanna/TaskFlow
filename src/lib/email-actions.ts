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

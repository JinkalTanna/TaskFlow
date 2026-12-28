// Supabase Edge Function: send-notification-email
// Sends branded transactional emails via Resend and logs every result to public.email_events.
// Secrets required (set in Supabase Dashboard -> Edge Functions -> Secrets):
//   RESEND_API_KEY, EMAIL_FROM, APP_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

type EmailKind =
  | "welcome"
  | "task_assigned"
  | "task_reassigned"
  | "task_updated"
  | "task_completed"
  | "project_invite"
  | "deadline_reminder"
  | "comment"
  | "test";

interface EmailPayload {
  kind: EmailKind;
  workspaceId?: string;
  recipientEmail?: string;
  recipientUserId?: string;
  recipientName?: string;
  taskId?: string;
  taskTitle?: string;
  taskDescription?: string;
  projectName?: string;
  assignedBy?: string;
  dueDate?: string | null;
  priority?: string;
  status?: string;
  commentBody?: string;
  appUrl?: string;
}

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

function renderEmail(payload: EmailPayload, appUrl: string): {
  subject: string;
  html: string;
  text: string;
} {
  const baseUrl = appUrl.replace(/\/$/, "");
  const name = payload.recipientName?.trim() || "there";
  const safeName = escapeHtml(name);
  const taskLink = payload.taskId ? `${baseUrl}/tasks?task=${payload.taskId}` : `${baseUrl}/tasks`;

  const wrap = (heading: string, bodyHtml: string, ctaLabel: string, ctaUrl: string) => `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:0;background:#f8f5ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1c1917;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #e7e5e4;border-radius:16px;overflow:hidden;">
        <tr><td style="padding:22px 28px;border-bottom:1px solid #f5f5f4;">
          <table role="presentation" cellspacing="0" cellpadding="0"><tr>
            <td style="width:36px;height:36px;background:linear-gradient(135deg,#fbbf24,#d97706);border-radius:10px;text-align:center;vertical-align:middle;font-weight:800;font-size:20px;color:#0c0a09;">T</td>
            <td style="padding-left:10px;font-weight:700;font-size:17px;color:#1c1917;">TaskFlow</td>
          </tr></table>
        </td></tr>
        <tr><td style="padding:28px;">
          <h1 style="margin:0 0 14px;font-size:21px;font-weight:700;color:#1c1917;">${escapeHtml(heading)}</h1>
          <div style="font-size:14.5px;line-height:1.6;color:#44403c;">${bodyHtml}</div>
          <div style="margin-top:24px;">
            <a href="${escapeHtml(ctaUrl)}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#d97706;color:#ffffff;font-weight:600;font-size:14px;text-decoration:none;">${escapeHtml(ctaLabel)}</a>
          </div>
        </td></tr>
        <tr><td style="padding:16px 28px;background:#fafaf9;border-top:1px solid #f5f5f4;font-size:12px;color:#78716c;">
          TaskFlow notifications · Manage preferences in Settings.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

  const detailsBlock = () => {
    const rows: Array<[string, string]> = [];
    if (payload.projectName) rows.push(["Project", payload.projectName]);
    if (payload.assignedBy) rows.push(["Assigned by", payload.assignedBy]);
    if (payload.priority) rows.push(["Priority", payload.priority.toUpperCase()]);
    if (payload.status) rows.push(["Status", payload.status.replaceAll("_", " ")]);
    if (payload.dueDate) rows.push(["Due date", payload.dueDate]);
    if (!rows.length) return "";
    return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:14px 0;background:#fafaf9;border:1px solid #e7e5e4;border-radius:10px;padding:10px 14px;">
      ${rows
        .map(
          ([k, v]) =>
            `<tr><td style="padding:4px 0;font-size:12.5px;color:#78716c;width:110px;">${escapeHtml(k)}</td><td style="padding:4px 0;font-size:13px;font-weight:600;color:#1c1917;">${escapeHtml(v)}</td></tr>`,
        )
        .join("")}
    </table>`;
  };

  switch (payload.kind) {
    case "welcome":
      return {
        subject: "Welcome to TaskFlow",
        text: `Hi ${name},\n\nYour TaskFlow workspace is ready: ${baseUrl}/dashboard`,
        html: wrap(
          `Welcome to TaskFlow, ${name}!`,
          `<p>Your workspace is ready. Create projects, organize tasks, and collaborate in real time.</p>`,
          "Open your workspace",
          `${baseUrl}/dashboard`,
        ),
      };
    case "task_assigned":
    case "task_reassigned": {
      const verb = payload.kind === "task_reassigned" ? "reassigned" : "assigned";
      const title = payload.taskTitle || "Untitled task";
      const desc = payload.taskDescription
        ? `<p style="margin:8px 0 0;color:#57534e;">${escapeHtml(payload.taskDescription)}</p>`
        : "";
      return {
        subject: `Task ${verb} to you: ${title}`,
        text: `Hi ${name},\n\nYou have been ${verb} "${title}".\nOpen in TaskFlow: ${taskLink}`,
        html: wrap(
          `Task ${verb} to you`,
          `<p>Hi ${safeName},</p><p><strong>${escapeHtml(title)}</strong> has been ${verb} to you.</p>${desc}${detailsBlock()}`,
          "Open task in TaskFlow",
          taskLink,
        ),
      };
    }
    case "task_completed": {
      const title = payload.taskTitle || "Untitled task";
      return {
        subject: `Task completed: ${title}`,
        text: `Hi ${name},\n\n"${title}" has been marked as completed.\nView: ${taskLink}`,
        html: wrap(
          "Task completed",
          `<p>Hi ${safeName},</p><p><strong>${escapeHtml(title)}</strong> has been marked as completed.</p>${detailsBlock()}`,
          "View task",
          taskLink,
        ),
      };
    }
    case "project_invite": {
      const project = payload.projectName || "a TaskFlow workspace";
      return {
        subject: `You're invited to ${project}`,
        text: `Hi ${name},\n\n${payload.assignedBy || "A teammate"} invited you to collaborate in ${project}.\nOpen: ${baseUrl}/dashboard`,
        html: wrap(
          `You're invited to ${project}`,
          `<p>Hi ${safeName},</p><p><strong>${escapeHtml(payload.assignedBy || "A teammate")}</strong> invited you to collaborate in <strong>${escapeHtml(project)}</strong>.</p>`,
          "Accept invitation",
          `${baseUrl}/dashboard`,
        ),
      };
    }
    case "deadline_reminder": {
      const title = payload.taskTitle || "Upcoming task";
      return {
        subject: `Reminder: "${title}" is due ${payload.dueDate ? `on ${payload.dueDate}` : "soon"}`,
        text: `Hi ${name},\n\nReminder: "${title}" is still incomplete and due ${payload.dueDate || "soon"}.\nOpen: ${taskLink}`,
        html: wrap(
          "Upcoming task deadline",
          `<p>Hi ${safeName},</p><p>This is a friendly reminder that <strong>${escapeHtml(title)}</strong> is still incomplete.</p>${detailsBlock()}`,
          "Open task",
          taskLink,
        ),
      };
    }
    case "comment": {
      const title = payload.taskTitle || "a task";
      return {
        subject: `New comment on: ${title}`,
        text: `Hi ${name},\n\nNew comment on "${title}": ${payload.commentBody || ""}\nView: ${taskLink}`,
        html: wrap(
          "New comment on your task",
          `<p>Hi ${safeName},</p><p>New comment on <strong>${escapeHtml(title)}</strong>:</p><blockquote style="margin:12px 0;padding:10px 14px;border-left:3px solid #f59e0b;background:#fffbeb;color:#44403c;">${escapeHtml(payload.commentBody || "")}</blockquote>`,
          "Reply in TaskFlow",
          taskLink,
        ),
      };
    }
    case "test":
      return {
        subject: "TaskFlow email delivery test",
        text: `Hi ${name},\n\nYour TaskFlow Resend integration is working!`,
        html: wrap(
          "Email delivery is working",
          `<p>Hi ${safeName},</p><p>This test email confirms your Supabase Edge Function and Resend integration are working properly.</p>`,
          "Open TaskFlow settings",
          `${baseUrl}/settings`,
        ),
      };
    default: {
      const title = payload.taskTitle || "Task update";
      return {
        subject: `Task updated: ${title}`,
        text: `Hi ${name},\n\n"${title}" was updated.\nOpen: ${taskLink}`,
        html: wrap(
          "Task updated",
          `<p>Hi ${safeName},</p><p><strong>${escapeHtml(title)}</strong> has been updated.</p>${detailsBlock()}`,
          "View task",
          taskLink,
        ),
      };
    }
  }
}

async function sendWithRetry(apiKey: string, body: Record<string, unknown>) {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true as const, id: (json as { id?: string }).id };
    if (res.status !== 429 && res.status < 500) {
      return {
        ok: false as const,
        error: (json as { message?: string }).message ?? `Resend HTTP ${res.status}`,
      };
    }
    if (attempt < 2) await new Promise((r) => setTimeout(r, 400));
  }
  return { ok: false as const, error: "Resend failed after retry." };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const resendKey = Deno.env.get("RESEND_API_KEY") ?? "";
  const from = Deno.env.get("EMAIL_FROM") ?? "";
  const defaultAppUrl = Deno.env.get("APP_URL") ?? "https://task-flow-gold-zeta.vercel.app";

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Authenticate either an internal cron secret / service role key OR a valid Supabase user JWT.
  const cronSecret = Deno.env.get("CRON_SECRET");
  const isInternal =
    (cronSecret && req.headers.get("x-cron-secret") === cronSecret) ||
    req.headers.get("authorization") === `Bearer ${serviceKey}`;

  if (!isInternal) {
    const authHeader = req.headers.get("authorization") ?? "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    const { data: userData, error: authError } = await admin.auth.getUser(token);
    if (authError || !userData.user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  }

  const payload = (await req.json()) as EmailPayload;
  let recipientEmail = payload.recipientEmail?.trim() ?? "";
  let recipientName = payload.recipientName?.trim() ?? "";

  if (payload.recipientUserId && (!recipientEmail || !recipientName)) {
    const { data: profile } = await admin
      .from("profiles")
      .select("email, name")
      .eq("id", payload.recipientUserId)
      .maybeSingle();
    if (!recipientEmail && profile?.email) recipientEmail = profile.email;
    if (!recipientName && profile?.name) recipientName = profile.name;
  }

  if (!recipientEmail) {
    return new Response(JSON.stringify({ status: "skipped", error: "No recipient email." }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  // Respect user notification preferences (never block welcome/test/security emails).
  if (payload.recipientUserId && !["welcome", "test"].includes(payload.kind)) {
    const { data: prefs } = await admin
      .from("notification_preferences")
      .select("*")
      .eq("user_id", payload.recipientUserId)
      .maybeSingle();

    const blocked =
      (prefs &&
        (payload.kind === "task_assigned" || payload.kind === "task_reassigned") &&
        prefs.task_assignment_emails === false) ||
      (prefs && payload.kind === "project_invite" && prefs.project_invitation_emails === false) ||
      (prefs && payload.kind === "deadline_reminder" && prefs.deadline_reminder_emails === false) ||
      (prefs &&
        ["task_updated", "task_completed", "comment"].includes(payload.kind) &&
        prefs.task_update_emails === false);

    if (blocked) {
      return new Response(JSON.stringify({ status: "skipped", reason: "Disabled by user preferences." }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  }

  const rendered = renderEmail({ ...payload, recipientName }, payload.appUrl || defaultAppUrl);

  let status: "sent" | "skipped" | "failed" = "skipped";
  let providerId: string | null = null;
  let errorMessage: string | null = null;

  if (!resendKey || !from) {
    errorMessage = "RESEND_API_KEY or EMAIL_FROM secret is not configured in Supabase.";
  } else {
    const result = await sendWithRetry(resendKey, {
      from,
      to: [recipientEmail],
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
    });
    if (result.ok) {
      status = "sent";
      providerId = result.id ?? null;
    } else {
      status = "failed";
      errorMessage = result.error;
    }
  }

  if (payload.workspaceId) {
    await admin.from("email_events").insert({
      workspace_id: payload.workspaceId,
      recipient: recipientEmail,
      kind: payload.kind,
      subject: rendered.subject,
      status,
      provider: "resend",
      provider_id: providerId,
      error_message: errorMessage,
    });
  }

  return new Response(JSON.stringify({ status, providerId, errorMessage }), {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
});

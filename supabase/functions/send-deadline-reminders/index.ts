// Supabase Edge Function: send-deadline-reminders
// Triggered hourly by Supabase Cron (pg_cron + pg_net).
// Finds incomplete tasks due today ("due_today") or tomorrow ("due_24h"), deduplicates via
// public.task_reminder_logs, creates in-app notifications and emails the assignee (SMTP when set, else Resend).
// Secrets: CRON_SECRET, APP_URL, and SMTP_USER + SMTP_PASS or RESEND_API_KEY + EMAIL_FROM
// (SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by Supabase).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { createTransport } from "npm:nodemailer@11.4.1";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

function renderReminder(input: {
  name: string;
  title: string;
  projectName: string | undefined;
  priority: string;
  status: string;
  dueDate: string;
  taskLink: string;
}) {
  const rows: Array<[string, string]> = [
    ...(input.projectName ? [["Project", input.projectName] as [string, string]] : []),
    ["Priority", input.priority.toUpperCase()],
    ["Status", input.status.replaceAll("_", " ")],
    ["Due date", input.dueDate],
  ];
  const details = rows
    .map(
      ([label, value]) =>
        `<tr><td style="padding:4px 0;font-size:12.5px;color:#78716c;width:110px;">${label}</td><td style="padding:4px 0;font-size:13px;font-weight:600;color:#1c1917;">${escapeHtml(value)}</td></tr>`,
    )
    .join("");

  return {
    subject: `Reminder: "${input.title}" is due on ${input.dueDate}`,
    text: `Hi ${input.name},\n\nReminder: "${input.title}" is still incomplete and due ${input.dueDate}.\nOpen: ${input.taskLink}`,
    html: `<!doctype html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:32px 16px;background:#f8f5ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1c1917;">
  <div style="max-width:560px;margin:0 auto;padding:28px;background:#ffffff;border:1px solid #e7e5e4;border-radius:16px;">
    <div style="font-weight:700;font-size:17px;margin-bottom:18px;">TaskFlow</div>
    <h1 style="margin:0 0 14px;font-size:21px;">Upcoming task deadline</h1>
    <p style="font-size:14.5px;line-height:1.6;color:#44403c;">Hi ${escapeHtml(input.name)},</p>
    <p style="font-size:14.5px;line-height:1.6;color:#44403c;"><strong>${escapeHtml(input.title)}</strong> is still incomplete.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:14px 0;">${details}</table>
    <a href="${escapeHtml(input.taskLink)}" style="display:inline-block;padding:12px 22px;border-radius:10px;background:#d97706;color:#ffffff;font-weight:600;font-size:14px;text-decoration:none;">Open task</a>
    <p style="margin:22px 0 0;font-size:12px;color:#78716c;">TaskFlow notifications. Manage preferences in Settings.</p>
  </div>
</body>
</html>`,
  };
}

async function sendWithRetry(apiKey: string, body: Record<string, unknown>) {
  let failure = "Resend failed after retry.";
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      });
      const payload = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
      if (res.ok) return { ok: true as const, id: payload.id ?? null };
      failure = payload.message ?? `Resend HTTP ${res.status}`;
      if (res.status !== 429 && res.status < 500) break;
    } catch (error) {
      failure = error instanceof Error ? error.message : "Network error while calling Resend.";
    }
    if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 600));
  }
  return { ok: false as const, error: failure };
}

Deno.serve(async (req) => {
  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const cronSecret = Deno.env.get("CRON_SECRET");
  const resendKey = Deno.env.get("RESEND_API_KEY") ?? "";
  const from = Deno.env.get("EMAIL_FROM") ?? "";
  const appUrl = (Deno.env.get("APP_URL") || "https://task-flow-gold-zeta.vercel.app").replace(
    /\/+$/,
    "",
  );

  // verify_jwt is disabled for this function (supabase/config.toml), so this check is the gate.
  const authorized =
    (!!cronSecret && req.headers.get("x-cron-secret") === cronSecret) ||
    (!!serviceKey && req.headers.get("authorization") === `Bearer ${serviceKey}`);
  if (!authorized) return json({ error: "Unauthorized" }, 401);

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const { data: tasks, error } = await admin
    .from("tasks")
    .select(
      "id, workspace_id, project_id, title, priority, status, due_date, assignee_id, projects(name)",
    )
    .neq("status", "completed")
    .not("assignee_id", "is", null)
    .in("due_date", [today, tomorrow]);

  if (error) return json({ error: error.message }, 500);

  let sent = 0;
  let skipped = 0;
  let failed = 0;

  const smtpUser = (Deno.env.get("SMTP_USER") ?? "").trim();
  const smtpPass = (Deno.env.get("SMTP_PASS") ?? "").replace(/\s+/g, "");
  const smtpPort = Number(Deno.env.get("SMTP_PORT")) || 465;
  // Ports 25 and 587 are blocked for Edge Functions; 465 is open.
  const transport =
    smtpUser && smtpPass
      ? createTransport({
          host: (Deno.env.get("SMTP_HOST") ?? "").trim() || "smtp.gmail.com",
          port: smtpPort,
          secure: smtpPort === 465,
          auth: { user: smtpUser, pass: smtpPass },
          connectionTimeout: 10_000,
          greetingTimeout: 10_000,
          socketTimeout: 10_000,
        })
      : null;

  // Shares the daily app-email budget (see claim_email) so sign-in codes are never starved.
  const { count: usedToday } = await admin
    .from("email_sends")
    .select("id", { count: "exact", head: true })
    .gt("created_at", new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString());
  const budget = Math.max(0, Math.min(50, 300 - (usedToday ?? 0)));
  let attempts = 0;

  for (const task of tasks ?? []) {
    // Stop before claiming a slot, so the next hourly run picks the rest up.
    if (attempts >= budget) break;
    const reminderType = task.due_date === today ? "due_today" : "due_24h";
    const slot = { task_id: task.id, reminder_type: reminderType, target_date: task.due_date };

    // Atomically claim this reminder slot so it can never send twice.
    const { error: claimError } = await admin.from("task_reminder_logs").insert(slot);
    if (claimError) {
      skipped++;
      continue;
    }

    try {
      const project = Array.isArray(task.projects) ? task.projects[0] : task.projects;
      const projectName = (project as { name?: string } | null)?.name;
      const label = reminderType === "due_today" ? "Due today" : "Due in 24 hours";

      // Only tell people who are still members of the task's workspace.
      const { data: member, error: memberError } = await admin
        .from("workspace_members")
        .select("user_id")
        .eq("workspace_id", task.workspace_id)
        .eq("user_id", task.assignee_id)
        .maybeSingle();
      if (memberError) throw new Error(memberError.message);

      if (!member) {
        skipped++;
        continue;
      }

      // Has its own dedupe key, so a retry does not create a second notification.
      const { error: notifyError } = await admin.rpc("create_app_notification", {
        p_user_id: task.assignee_id,
        p_workspace_id: task.workspace_id,
        p_actor_id: null,
        p_title: `${label}: ${task.title}`.slice(0, 300),
        p_message: projectName
          ? `Project: ${projectName}`
          : "Complete this task before its deadline.",
        p_type: "due",
        p_task_id: task.id,
        p_project_id: task.project_id,
        p_dedupe_key: `reminder:${reminderType}:${task.id}:${task.due_date}`,
      });
      if (notifyError) throw new Error(notifyError.message);

      const { data: prefs, error: prefsError } = await admin
        .from("notification_preferences")
        .select("deadline_reminder_emails")
        .eq("user_id", task.assignee_id)
        .maybeSingle();
      if (prefsError) throw new Error(prefsError.message);

      if (prefs?.deadline_reminder_emails === false || !(transport || (resendKey && from))) {
        skipped++;
        continue;
      }

      // The auth record is the only address the user cannot edit freely.
      const { data: account, error: accountError } = await admin.auth.admin.getUserById(
        task.assignee_id,
      );
      if (accountError) throw new Error(accountError.message);
      const recipient = account.user?.email;
      if (!recipient) {
        skipped++;
        continue;
      }

      const { data: profile } = await admin
        .from("profiles")
        .select("name")
        .eq("id", task.assignee_id)
        .maybeSingle();

      const rendered = renderReminder({
        name: profile?.name?.trim() || "there",
        title: task.title,
        projectName,
        priority: task.priority,
        status: task.status,
        dueDate: task.due_date,
        taskLink: `${appUrl}/tasks?task=${task.id}`,
      });
      attempts++;
      await admin.from("email_sends").insert({});
      let result: { ok: true; id: string | null } | { ok: false; error: string };
      if (transport) {
        try {
          const info = await transport.sendMail({
            from: { name: "TaskFlow", address: smtpUser },
            to: { name: "", address: recipient },
            subject: rendered.subject.replace(/[\r\n]+/g, " "),
            html: rendered.html,
            text: rendered.text,
          });
          result = { ok: true, id: info.messageId ?? null };
        } catch (error) {
          console.error("SMTP send failed:", error);
          result = { ok: false, error: "The email could not be sent." };
        }
      } else {
        result = await sendWithRetry(resendKey, { from, to: [recipient], ...rendered });
      }

      const { error: eventError } = await admin.from("email_events").insert({
        workspace_id: task.workspace_id,
        recipient,
        kind: "deadline_reminder",
        subject: rendered.subject,
        status: result.ok ? "sent" : "failed",
        provider: transport ? "smtp" : "resend",
        provider_id: result.ok ? result.id : null,
        error_message: result.ok ? null : result.error,
      });
      if (eventError) console.error("Could not log email event:", eventError.message);

      if (!result.ok) throw new Error(result.error);
      sent++;
    } catch (failure) {
      // Release the slot so the next cron run retries this reminder.
      console.error(`Reminder for task ${task.id} failed:`, failure);
      await admin.from("task_reminder_logs").delete().match(slot);
      failed++;
    }
  }

  transport?.close();
  return json({ ok: true, checked: (tasks ?? []).length, sent, skipped, failed });
});

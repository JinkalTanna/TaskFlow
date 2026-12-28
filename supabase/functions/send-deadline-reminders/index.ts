// Supabase Edge Function: send-deadline-reminders
// Triggered hourly by Supabase Cron (pg_cron + pg_net).
// Finds incomplete tasks due today ("due_today") or tomorrow ("due_24h"),
// deduplicates via public.task_reminder_logs, creates in-app notifications,
// and calls send-notification-email for email reminders.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const cronSecret = Deno.env.get("CRON_SECRET");
  const appUrl = Deno.env.get("APP_URL") ?? "https://task-flow-gold-zeta.vercel.app";

  const authorized =
    (cronSecret && req.headers.get("x-cron-secret") === cronSecret) ||
    req.headers.get("authorization") === `Bearer ${serviceKey}`;

  if (!authorized) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const tomorrowDate = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const tomorrow = tomorrowDate.toISOString().slice(0, 10);

  const { data: tasks, error } = await admin
    .from("tasks")
    .select("id, workspace_id, project_id, title, description, priority, status, due_date, assignee_id, projects(name)")
    .neq("status", "completed")
    .not("assignee_id", "is", null)
    .in("due_date", [today, tomorrow]);

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  let sentCount = 0;
  let skippedCount = 0;

  for (const task of tasks ?? []) {
    const reminderType = task.due_date === today ? "due_today" : "due_24h";
    const targetDate = task.due_date as string;

    // Atomically claim this reminder slot so it can never send twice.
    const { error: logError } = await admin.from("task_reminder_logs").insert({
      task_id: task.id,
      reminder_type: reminderType,
      target_date: targetDate,
    });

    if (logError) {
      skippedCount++;
      continue;
    }

    const label = reminderType === "due_today" ? "Due today" : "Due in 24 hours";
    const projectRel = Array.isArray(task.projects) ? task.projects[0] : task.projects;
    const projectName = (projectRel as { name?: string } | null)?.name ?? undefined;

    await admin.rpc("create_app_notification", {
      p_user_id: task.assignee_id,
      p_workspace_id: task.workspace_id,
      p_actor_id: null,
      p_title: `${label}: ${task.title}`,
      p_message: projectName ? `Project: ${projectName}` : "Complete this task before its deadline.",
      p_type: "due",
      p_task_id: task.id,
      p_project_id: task.project_id,
      p_dedupe_key: `reminder:${reminderType}:${task.id}:${targetDate}`,
    });

    // Forward to send-notification-email Edge Function (respects user email preferences).
    await fetch(`${supabaseUrl}/functions/v1/send-notification-email`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${serviceKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        kind: "deadline_reminder",
        workspaceId: task.workspace_id,
        recipientUserId: task.assignee_id,
        taskId: task.id,
        taskTitle: task.title,
        taskDescription: task.description,
        projectName,
        dueDate: task.due_date,
        priority: task.priority,
        status: task.status,
        appUrl,
      }),
    }).catch(() => {});

    sentCount++;
  }

  return new Response(
    JSON.stringify({ ok: true, checked: (tasks ?? []).length, sent: sentCount, skipped: skippedCount }),
    { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
  );
});

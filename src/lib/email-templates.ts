export type RenderedEmail = {
  subject: string;
  html: string;
  text: string;
};

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function layout(input: {
  preview: string;
  heading: string;
  bodyHtml: string;
  ctaLabel: string;
  ctaUrl: string;
  footerNote?: string;
}): string {
  const safeUrl = escapeHtml(input.ctaUrl);
  const safeCta = escapeHtml(input.ctaLabel);
  const safePreview = escapeHtml(input.preview);
  const safeHeading = escapeHtml(input.heading);
  const safeFooter = escapeHtml(
    input.footerNote ?? "You received this email because you have a TaskFlow account.",
  );

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${safeHeading}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#f8f5ef;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1c1917;">
    <span style="display:none;max-height:0;overflow:hidden;opacity:0;">${safePreview}</span>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background-color:#ffffff;border:1px solid #e7e5e4;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="padding:24px 28px 16px;border-bottom:1px solid #f5f5f4;">
                <table role="presentation" cellspacing="0" cellpadding="0">
                  <tr>
                    <td style="width:36px;height:36px;background:linear-gradient(135deg,#fbbf24,#d97706);border-radius:10px;text-align:center;vertical-align:middle;font-weight:800;font-size:20px;color:#0c0a09;">T</td>
                    <td style="padding-left:10px;font-weight:700;font-size:17px;letter-spacing:-0.01em;color:#1c1917;">TaskFlow</td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;font-weight:700;color:#1c1917;">${safeHeading}</h1>
                <div style="font-size:15px;line-height:1.6;color:#44403c;">
                  ${input.bodyHtml}
                </div>
                <table role="presentation" cellspacing="0" cellpadding="0" style="margin-top:24px;">
                  <tr>
                    <td style="border-radius:10px;background-color:#d97706;">
                      <a href="${safeUrl}" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;">${safeCta}</a>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:18px 28px;background-color:#fafaf9;border-top:1px solid #f5f5f4;font-size:12px;line-height:1.5;color:#78716c;">
                ${safeFooter}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

export function welcomeEmail(input: { name: string; appUrl: string }): RenderedEmail {
  const name = input.name.trim() || "there";
  const url = `${input.appUrl.replace(/\/$/, "")}/dashboard`;
  return {
    subject: "Welcome to TaskFlow",
    text: `Hi ${name},\n\nYour TaskFlow workspace is ready. Start organizing projects, tasks, commitments, and decisions at ${url}.\n`,
    html: layout({
      preview: "Your TaskFlow workspace is ready.",
      heading: `Welcome to TaskFlow, ${name}!`,
      bodyHtml: `
        <p style="margin:0 0 12px;">Your workspace is set up and ready to go.</p>
        <p style="margin:0;">Create your first project, organize tasks on the Kanban board, and track commitments and risks from one calm workspace.</p>
      `,
      ctaLabel: "Open your workspace",
      ctaUrl: url,
    }),
  };
}

type TaskEmailInput = {
  recipientName: string;
  taskId: string;
  taskTitle: string;
  status?: string | undefined;
  projectName?: string | undefined;
  appUrl: string;
};

const taskUrl = (input: TaskEmailInput) =>
  `${input.appUrl.replace(/\/$/, "")}/tasks?task=${encodeURIComponent(input.taskId)}`;

export function taskAssignedEmail(input: TaskEmailInput & { reassigned?: boolean }): RenderedEmail {
  const name = input.recipientName.trim() || "there";
  const url = taskUrl(input);
  const verb = input.reassigned ? "reassigned" : "assigned";
  const projectLine = input.projectName
    ? ` in <strong>${escapeHtml(input.projectName)}</strong>`
    : "";
  const statusLine = input.status
    ? ` (status: ${escapeHtml(input.status.replaceAll("_", " "))})`
    : "";

  return {
    subject: `${input.reassigned ? "Reassigned" : "Assigned"} to you: ${input.taskTitle}`,
    text: `Hi ${name},\n\nYou have been ${verb} a task: ${input.taskTitle}${input.projectName ? ` in ${input.projectName}` : ""}${input.status ? ` (${input.status.replaceAll("_", " ")})` : ""}.\n\nOpen task: ${url}\n`,
    html: layout({
      preview: `You were ${verb} "${input.taskTitle}".`,
      heading: `New task ${verb} to you`,
      bodyHtml: `
        <p style="margin:0 0 12px;">Hi ${escapeHtml(name)},</p>
        <p style="margin:0;">You have been ${verb} <strong>${escapeHtml(input.taskTitle)}</strong>${projectLine}${statusLine}.</p>
      `,
      ctaLabel: "View task",
      ctaUrl: url,
    }),
  };
}

export function taskUpdatedEmail(input: TaskEmailInput & { completed?: boolean }): RenderedEmail {
  const name = input.recipientName.trim() || "there";
  const url = taskUrl(input);
  const verb = input.completed ? "completed" : "updated";
  const projectLine = input.projectName
    ? ` in <strong>${escapeHtml(input.projectName)}</strong>`
    : "";
  const statusLabel = input.completed ? undefined : input.status?.replaceAll("_", " ");

  return {
    subject: `Task ${verb}: ${input.taskTitle}`,
    text: `Hi ${name},\n\nA task assigned to you was ${verb}: ${input.taskTitle}${statusLabel ? ` (status: ${statusLabel})` : ""}.\n\nOpen task: ${url}\n`,
    html: layout({
      preview: `"${input.taskTitle}" was ${verb}.`,
      heading: `Task ${verb}`,
      bodyHtml: `
        <p style="margin:0 0 12px;">Hi ${escapeHtml(name)},</p>
        <p style="margin:0;"><strong>${escapeHtml(input.taskTitle)}</strong>${projectLine} was ${verb}${statusLabel ? `. Status: <strong>${escapeHtml(statusLabel)}</strong>` : ""}.</p>
      `,
      ctaLabel: "Open task",
      ctaUrl: url,
    }),
  };
}

export function projectInviteEmail(input: {
  recipientName: string;
  inviterName: string;
  workspaceName: string;
  role: string;
  acceptUrl: string;
}): RenderedEmail {
  const { recipientName, inviterName, workspaceName, role, acceptUrl } = input;
  return {
    subject: `${inviterName} invited you to ${workspaceName} on TaskFlow`,
    text: `Hi ${recipientName},\n\n${inviterName} invited you to join ${workspaceName} as ${role}.\n\nAccept invitation: ${acceptUrl}\n`,
    html: layout({
      preview: `${inviterName} invited you to ${workspaceName}.`,
      heading: `You're invited to ${workspaceName}`,
      bodyHtml: `
        <p style="margin:0;">Hi ${escapeHtml(recipientName)}, <strong>${escapeHtml(inviterName)}</strong> invited you to collaborate in <strong>${escapeHtml(workspaceName)}</strong> as <strong>${escapeHtml(role)}</strong>.</p>
      `,
      ctaLabel: "Accept invitation",
      ctaUrl: acceptUrl,
      footerNote: "If you were not expecting this invitation, you can ignore this email.",
    }),
  };
}

export function testEmail(input: { recipientName: string; appUrl: string }): RenderedEmail {
  const name = input.recipientName.trim() || "there";
  const url = `${input.appUrl.replace(/\/$/, "")}/settings`;
  return {
    subject: "TaskFlow email delivery test",
    text: `Hi ${name},\n\nYour TaskFlow custom mailing system is configured and delivering emails properly.\n`,
    html: layout({
      preview: "Your TaskFlow email delivery is working.",
      heading: "Email delivery is working",
      bodyHtml: `
        <p style="margin:0 0 12px;">Hi ${escapeHtml(name)},</p>
        <p style="margin:0;">This is a test email from TaskFlow. Your transactional email pipeline is connected and delivering messages successfully.</p>
      `,
      ctaLabel: "Open TaskFlow settings",
      ctaUrl: url,
      footerNote: "Sent as a test from your TaskFlow Settings page.",
    }),
  };
}

export function loginEmail(input: { name: string; when: string; appUrl: string }): RenderedEmail {
  const name = input.name.trim() || "there";
  const url = `${input.appUrl.replace(/\/$/, "")}/profile`;
  return {
    subject: "New sign-in to TaskFlow",
    text: `Hi ${name},\n\nYour TaskFlow account was signed in to on ${input.when}.\n\nIf this was not you, change your password: ${url}\n`,
    html: layout({
      preview: "Your TaskFlow account was just signed in to.",
      heading: "New sign-in to your account",
      bodyHtml: `
        <p style="margin:0;">Hi ${escapeHtml(name)}, your TaskFlow account was signed in to on <strong>${escapeHtml(input.when)}</strong>.</p>
        <p style="margin:12px 0 0;">If this was not you, change your password.</p>
      `,
      ctaLabel: "Review account",
      ctaUrl: url,
    }),
  };
}

export function commentEmail(input: {
  recipientName: string;
  authorName: string;
  taskTitle: string;
  comment: string;
  taskId: string;
  appUrl: string;
}): RenderedEmail {
  const { recipientName, authorName, taskTitle, comment } = input;
  const url = `${input.appUrl.replace(/\/$/, "")}/tasks?task=${encodeURIComponent(input.taskId)}`;
  return {
    subject: `${authorName} commented on ${taskTitle}`,
    text: `Hi ${recipientName},\n\n${authorName} commented on "${taskTitle}":\n\n${comment}\n\nOpen TaskFlow: ${url}\n`,
    html: layout({
      preview: `${authorName} commented on ${taskTitle}.`,
      heading: "New comment on a task",
      bodyHtml: `
        <p style="margin:0;">Hi ${escapeHtml(recipientName)}, <strong>${escapeHtml(authorName)}</strong> commented on <strong>${escapeHtml(taskTitle)}</strong>:</p>
        <p style="margin:12px 0 0;white-space:pre-wrap;">${escapeHtml(comment)}</p>
      `,
      ctaLabel: "Open task",
      ctaUrl: url,
    }),
  };
}

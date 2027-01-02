export type EmailDeliveryResult = {
  status: "sent" | "skipped" | "failed";
  provider: "resend" | "smtp";
  providerId?: string;
  errorMessage?: string;
};

export function getEmailProviderConfig() {
  const apiKey = process.env["RESEND_API_KEY"]?.trim();
  const from = process.env["EMAIL_FROM"]?.trim();
  // Links in emails come only from the server environment, never from the request.
  const appUrl = (
    process.env["APP_URL"]?.trim() ||
    (process.env["VERCEL_PROJECT_PRODUCTION_URL"]
      ? `https://${process.env["VERCEL_PROJECT_PRODUCTION_URL"]}`
      : "http://localhost:8080")
  ).replace(/\/+$/, "");

  // SMTP (a Gmail app password works) reaches any recipient; it wins over Resend.
  const smtpUser = process.env["SMTP_USER"]?.trim();
  // Google shows app passwords in groups of four; the spaces are not part of them.
  const smtpPass = process.env["SMTP_PASS"]?.replace(/\s+/g, "");
  const smtp =
    smtpUser && smtpPass
      ? {
          host: process.env["SMTP_HOST"]?.trim() || "smtp.gmail.com",
          port: Number(process.env["SMTP_PORT"]) || 465,
          user: smtpUser,
          pass: smtpPass,
        }
      : null;

  return {
    apiKey,
    from,
    appUrl,
    smtp,
    configured: Boolean(smtp || (apiKey && from)),
  };
}

type Smtp = NonNullable<ReturnType<typeof getEmailProviderConfig>["smtp"]>;

async function sendOverSmtp(
  smtp: Smtp,
  input: { to: string; subject: string; html: string; text: string },
): Promise<EmailDeliveryResult> {
  try {
    const { createTransport } = await import("nodemailer");
    const transport = createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      auth: { user: smtp.user, pass: smtp.pass },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 10_000,
    });
    const info = await transport.sendMail({
      from: { name: "TaskFlow", address: smtp.user },
      // An object, so the address is never parsed as a list of recipients.
      to: { name: "", address: input.to },
      subject: input.subject.replace(/[\r\n]+/g, " "),
      html: input.html,
      text: input.text,
    });
    return { status: "sent", provider: "smtp", providerId: info.messageId };
  } catch (error) {
    // Workspace members can read the log, so the details stay on the server.
    console.error("SMTP send failed:", error);
    return { status: "failed", provider: "smtp", errorMessage: "The email could not be sent." };
  }
}

export async function sendTransactionalEmail(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<EmailDeliveryResult> {
  const { apiKey, from, smtp } = getEmailProviderConfig();
  if (smtp) return sendOverSmtp(smtp, input);

  if (!apiKey || !from) {
    return {
      status: "skipped",
      provider: "resend",
      errorMessage: "RESEND_API_KEY or EMAIL_FROM is not configured.",
    };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [input.to],
        subject: input.subject,
        html: input.html,
        text: input.text,
      }),
    });

    const body = (await response.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
      error?: string;
    };

    if (!response.ok) {
      return {
        status: "failed",
        provider: "resend",
        errorMessage: body.message ?? body.error ?? `Resend returned HTTP ${response.status}.`,
      };
    }

    return {
      status: "sent",
      provider: "resend",
      ...(body.id ? { providerId: body.id } : {}),
    };
  } catch (error) {
    return {
      status: "failed",
      provider: "resend",
      errorMessage: error instanceof Error ? error.message : "Unknown email delivery error.",
    };
  }
}

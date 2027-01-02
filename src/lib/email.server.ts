export type EmailDeliveryResult = {
  status: "sent" | "skipped" | "failed";
  provider: "resend";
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

  return {
    apiKey,
    from,
    appUrl,
    configured: Boolean(apiKey && from),
  };
}

export async function sendTransactionalEmail(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
}): Promise<EmailDeliveryResult> {
  const { apiKey, from } = getEmailProviderConfig();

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

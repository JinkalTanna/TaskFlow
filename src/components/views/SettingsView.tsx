import { useCallback, useEffect, useState } from "react";
import { Sun, Moon, Monitor, Bell, Check, Mail, Send, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useApp, type Theme } from "@/lib/store";
import { getAccessToken } from "@/lib/api";
import { getEmailStatusFn, sendTestEmailFn } from "@/lib/email-actions";
import { supabase } from "@/lib/supabase";
import type { NotificationPreferences } from "@/data/types";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type EmailEventRow = {
  id: string;
  recipient: string;
  kind: string;
  subject: string;
  status: "sent" | "skipped" | "failed";
  error_message: string | null;
  created_at: string;
};

const notificationToggles: {
  key: keyof NotificationPreferences;
  label: string;
  description: string;
}[] = [
  {
    key: "taskAssignmentEmails",
    label: "Task assignment emails",
    description: "Receive an email when a task is assigned or reassigned to you",
  },
  {
    key: "deadlineReminderEmails",
    label: "Deadline reminder emails",
    description: "24 hours before a task is due and on the due date",
  },
  {
    key: "taskUpdateEmails",
    label: "Task update emails",
    description: "Receive emails for status, priority or due date changes, and completions",
  },
  {
    key: "commentEmails",
    label: "Comment emails",
    description: "When someone comments on a task you created or are assigned to",
  },
  {
    key: "inAppNotifications",
    label: "In-app notifications",
    description: "Show alerts in the notification bell and centre",
  },
];

const notConfigured = "Email delivery isn't configured yet.";

/** Hides server configuration names from provider errors. */
const describeEmailError = (message?: string | null) =>
  message && /RESEND_API_KEY|EMAIL_FROM|SMTP_/.test(message) ? notConfigured : message;

function ThemeOption({
  theme,
  label,
  icon: Icon,
  active,
  onClick,
}: {
  theme: Theme;
  label: string;
  icon: typeof Sun;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex flex-col items-center gap-2 rounded-xl border-2 px-6 py-4 text-sm font-medium transition-all",
        active
          ? "border-brand bg-brand-soft/50 text-brand"
          : "border-border bg-card text-muted-foreground hover:border-border/80 hover:bg-accent",
      )}
      aria-pressed={active}
    >
      <Icon className="size-5" />
      {label}
      {active && <Check className="size-3.5 text-brand" />}
    </button>
  );
}

export function SettingsView() {
  const {
    theme,
    setTheme,
    isAdmin,
    workspaceId,
    notificationPreferences,
    updateNotificationPreferences,
  } = useApp();

  // Email delivery status & log (admins only)
  const [emailStatus, setEmailStatus] = useState<{
    configured: boolean;
    provider: string;
    apiKeyConfigured: boolean;
    fromConfigured: boolean;
  } | null>(null);
  const [emailEvents, setEmailEvents] = useState<EmailEventRow[]>([]);
  const [loadingEmail, setLoadingEmail] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);

  const loadEmailInfo = useCallback(async () => {
    setLoadingEmail(true);
    try {
      const status = await getEmailStatusFn();
      setEmailStatus(status);
      if (supabase && workspaceId) {
        const { data } = await supabase
          .from("email_events")
          .select("id, recipient, kind, subject, status, error_message, created_at")
          .eq("workspace_id", workspaceId)
          .order("created_at", { ascending: false })
          .limit(10);
        setEmailEvents((data as EmailEventRow[] | null) ?? []);
      }
    } catch {
      // Non-fatal in local/offline preview
    } finally {
      setLoadingEmail(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    if (isAdmin) void loadEmailInfo();
  }, [isAdmin, loadEmailInfo]);

  const handleSendTestEmail = async () => {
    setSendingTest(true);
    try {
      const accessToken = await getAccessToken();
      if (!accessToken) {
        toast.error("Please sign in again before sending a test email.");
        return;
      }
      const result = await sendTestEmailFn({
        data: { accessToken },
      });
      if (result.status === "sent") {
        toast.success("Test email sent! Check your inbox.");
      } else if (result.status === "skipped") {
        toast.info(describeEmailError(result.errorMessage) ?? notConfigured);
      } else {
        toast.error(describeEmailError(result.errorMessage) ?? "Failed to send test email.");
      }
      await loadEmailInfo();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to send test email.");
    } finally {
      setSendingTest(false);
    }
  };

  const setPreference = async (
    key: keyof NotificationPreferences,
    label: string,
    enabled: boolean,
  ) => {
    if (await updateNotificationPreferences({ [key]: enabled })) {
      toast.success(`${label} ${enabled ? "enabled" : "disabled"}`);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">Manage your preferences.</p>
      </div>

      {/* Appearance */}
      <Card className="border-border/80 shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <div className="grid size-8 place-items-center rounded-lg bg-brand-soft text-brand">
              <Sun className="size-4" />
            </div>
            <div>
              <CardTitle className="text-base">Appearance</CardTitle>
              <CardDescription className="text-xs">Choose your preferred theme.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Theme */}
          <div className="space-y-3">
            <Label className="text-sm font-medium">Theme</Label>
            <div className="flex flex-wrap gap-3">
              <ThemeOption
                theme="light"
                label="Light"
                icon={Sun}
                active={theme === "light"}
                onClick={() => setTheme("light")}
              />
              <ThemeOption
                theme="dark"
                label="Dark"
                icon={Moon}
                active={theme === "dark"}
                onClick={() => setTheme("dark")}
              />
              <ThemeOption
                theme="system"
                label="System"
                icon={Monitor}
                active={theme === "system"}
                onClick={() => setTheme("system")}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Notifications */}
      <Card className="border-border/80 shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <div className="grid size-8 place-items-center rounded-lg bg-info-soft text-info">
              <Bell className="size-4" />
            </div>
            <div>
              <CardTitle className="text-base">Notifications</CardTitle>
              <CardDescription className="text-xs">
                Control what notifications you receive.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {notificationToggles.map((item) => (
              <div key={item.key} className="space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <Label htmlFor={item.key} className="text-sm font-medium cursor-pointer">
                      {item.label}
                    </Label>
                    <p className="text-xs text-muted-foreground">{item.description}</p>
                  </div>
                  <Switch
                    id={item.key}
                    checked={notificationPreferences[item.key]}
                    onCheckedChange={(v) => void setPreference(item.key, item.label, v)}
                  />
                </div>
                <Separator />
              </div>
            ))}
            <p className="rounded-lg border border-border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground">
              Essential security emails (email verification, OTP codes, and password resets) are
              always enabled.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Email Delivery */}
      {isAdmin && (
        <Card className="border-border/80 shadow-sm">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="grid size-8 place-items-center rounded-lg bg-brand-soft text-brand">
                  <Mail className="size-4" />
                </div>
                <div>
                  <CardTitle className="text-base">Email Delivery</CardTitle>
                  <CardDescription className="text-xs">
                    Test email delivery and review recent messages.
                  </CardDescription>
                </div>
              </div>
              <Badge
                variant={emailStatus?.configured ? "default" : "secondary"}
                className={cn(
                  emailStatus?.configured &&
                    "bg-success-soft text-success hover:bg-success-soft border border-success/25",
                )}
              >
                {emailStatus
                  ? emailStatus.configured
                    ? "Connected"
                    : "Not configured"
                  : "Checking…"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {emailStatus && !emailStatus.configured && (
              <p className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                {notConfigured} Ask whoever hosts this app to set up an email provider.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                className="gap-1.5"
                onClick={handleSendTestEmail}
                disabled={sendingTest}
              >
                {sendingTest ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <Send className="size-3.5" />
                )}
                Send test email
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => void loadEmailInfo()}
                disabled={loadingEmail}
              >
                <RefreshCw className={cn("size-3.5", loadingEmail && "animate-spin")} />
                Refresh log
              </Button>
            </div>

            <Separator />

            <div className="space-y-2">
              <p className="text-xs font-medium text-muted-foreground">Recent delivery events</p>
              {emailEvents.length === 0 ? (
                <p className="text-xs text-muted-foreground">No email events logged yet.</p>
              ) : (
                <div className="space-y-2">
                  {emailEvents.map((event) => (
                    <div
                      key={event.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{event.subject}</p>
                        <p className="truncate text-muted-foreground">
                          {event.recipient} · {event.kind.replaceAll("_", " ")}
                        </p>
                        {event.error_message && (
                          <p className="truncate text-danger">
                            {describeEmailError(event.error_message)}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Badge
                          variant="outline"
                          className={cn(
                            event.status === "sent" && "border-success/30 text-success",
                            event.status === "skipped" && "border-warning/30 text-warning",
                            event.status === "failed" && "border-danger/30 text-danger",
                          )}
                        >
                          {event.status}
                        </Badge>
                        <span className="text-muted-foreground">
                          {new Date(event.created_at).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

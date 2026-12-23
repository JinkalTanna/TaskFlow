import { useState } from "react";
import {
  Sun,
  Moon,
  Monitor,
  Bell,
  Lock,
  Building2,
  AlignJustify,
  AlignLeft,
  Check,
  Globe,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useApp, type Theme } from "@/lib/store";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type Density = "comfortable" | "compact";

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
  const { theme, setTheme } = useApp();
  const [density, setDensity] = useState<Density>("comfortable");

  // Notification preferences
  const [notifAssignment, setNotifAssignment] = useState(true);
  const [notifDue, setNotifDue] = useState(true);
  const [notifMention, setNotifMention] = useState(true);
  const [notifMilestone, setNotifMilestone] = useState(false);
  const [notifEmail, setNotifEmail] = useState(false);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your preferences and workspace settings.
        </p>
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
              <CardDescription className="text-xs">
                Choose your preferred theme and density.
              </CardDescription>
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

          <Separator />

          {/* Density */}
          <div className="space-y-3">
            <Label className="text-sm font-medium">Density</Label>
            <div className="flex flex-wrap gap-3">
              <button
                onClick={() => setDensity("comfortable")}
                className={cn(
                  "flex items-center gap-2 rounded-xl border-2 px-5 py-3 text-sm font-medium transition-all",
                  density === "comfortable"
                    ? "border-brand bg-brand-soft/50 text-brand"
                    : "border-border bg-card text-muted-foreground hover:bg-accent",
                )}
              >
                <AlignJustify className="size-4" />
                Comfortable
                {density === "comfortable" && <Check className="size-3.5 text-brand" />}
              </button>
              <button
                onClick={() => setDensity("compact")}
                className={cn(
                  "flex items-center gap-2 rounded-xl border-2 px-5 py-3 text-sm font-medium transition-all",
                  density === "compact"
                    ? "border-brand bg-brand-soft/50 text-brand"
                    : "border-border bg-card text-muted-foreground hover:bg-accent",
                )}
              >
                <AlignLeft className="size-4" />
                Compact
                {density === "compact" && <Check className="size-3.5 text-brand" />}
              </button>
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
            {[
              {
                id: "notif-assignment",
                label: "Task assignments",
                description: "When someone assigns you a task",
                value: notifAssignment,
                setter: setNotifAssignment,
              },
              {
                id: "notif-due",
                label: "Due date reminders",
                description: "24 hours before a task is due",
                value: notifDue,
                setter: setNotifDue,
              },
              {
                id: "notif-mention",
                label: "Mentions",
                description: "When someone mentions you in a comment",
                value: notifMention,
                setter: setNotifMention,
              },
              {
                id: "notif-milestone",
                label: "Milestone updates",
                description: "When project milestones are completed",
                value: notifMilestone,
                setter: setNotifMilestone,
              },
              {
                id: "notif-email",
                label: "Email digest",
                description: "Daily summary of activity sent to your email",
                value: notifEmail,
                setter: setNotifEmail,
              },
            ].map((item, i, arr) => (
              <div key={item.id}>
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <Label htmlFor={item.id} className="text-sm font-medium cursor-pointer">
                      {item.label}
                    </Label>
                    <p className="text-xs text-muted-foreground">{item.description}</p>
                  </div>
                  <Switch
                    id={item.id}
                    checked={item.value}
                    onCheckedChange={(v) => {
                      item.setter(v);
                      toast.success(`${item.label} notifications ${v ? "enabled" : "disabled"}`);
                    }}
                  />
                </div>
                {i < arr.length - 1 && <Separator className="mt-4" />}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Workspace */}
      <Card className="border-border/80 shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <div className="grid size-8 place-items-center rounded-lg bg-success-soft text-success">
              <Building2 className="size-4" />
            </div>
            <div>
              <CardTitle className="text-base">Workspace</CardTitle>
              <CardDescription className="text-xs">Manage workspace-wide settings.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Default project view</p>
              <p className="text-xs text-muted-foreground">Board view for all projects</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => toast.info("Saved")}>
              Save
            </Button>
          </div>
          <Separator />
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Working hours</p>
              <p className="text-xs text-muted-foreground">9:00 AM – 6:00 PM</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => toast.info("Working hours saved")}>
              Edit
            </Button>
          </div>
          <Separator />
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Language & region</p>
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <Globe className="size-3" />
                English (India) · GMT+5:30
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => toast.info("Language settings")}>
              Change
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Danger zone */}
      <Card className="border-danger/20 bg-danger-soft/20 shadow-sm">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <div className="grid size-8 place-items-center rounded-lg bg-danger-soft text-danger">
              <Lock className="size-4" />
            </div>
            <div>
              <CardTitle className="text-base text-danger">Danger Zone</CardTitle>
              <CardDescription className="text-xs">Irreversible account actions.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Delete account</p>
              <p className="text-xs text-muted-foreground">
                Permanently delete your account and all associated data.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="border-danger/40 text-danger hover:bg-danger-soft hover:text-danger"
              onClick={() => toast.error("Please contact support to delete your account")}
            >
              Delete account
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

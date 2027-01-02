import { useState } from "react";
import { Mail, Clock, Shield, Edit3, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { useApp } from "@/lib/store";
import { sendRecoveryOtp } from "@/lib/api";
import { requireSupabase } from "@/lib/supabase";
import { UserAvatar } from "@/components/common/bits";
import { toast } from "sonner";

type ProfileForm = { name: string; title: string; timezone: string };

function isTimezone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const errorText = (error: unknown) =>
  error instanceof Error ? error.message : "Please try again.";

export function ProfileView() {
  const { currentUser, updateProfile } = useApp();
  /** `null` when not editing. Filled when editing starts, so late-loading data is used. */
  const [form, setForm] = useState<ProfileForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const startEdit = () =>
    setForm({
      name: currentUser.name,
      title: currentUser.title,
      timezone: currentUser.timezone,
    });

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || saving) return;
    const patch: Partial<ProfileForm> = {};
    for (const key of ["name", "title", "timezone"] as const) {
      if (form[key].trim() !== currentUser[key]) patch[key] = form[key].trim();
    }
    if (patch.timezone && !isTimezone(patch.timezone)) {
      toast.error("Unknown timezone", { description: "Use a name such as Asia/Kolkata." });
      return;
    }
    if (!Object.keys(patch).length) {
      setForm(null);
      return;
    }
    setSaving(true);
    const ok = await updateProfile(patch);
    setSaving(false);
    if (!ok) return;
    toast.success("Profile updated");
    setForm(null);
  };

  const changePassword = async () => {
    setSendingReset(true);
    try {
      await sendRecoveryOtp(currentUser.email);
      toast.success("Password reset email sent", {
        description: `Check ${currentUser.email} for the link.`,
      });
    } catch (error) {
      toast.error("Couldn't send the reset email", { description: errorText(error) });
    } finally {
      setSendingReset(false);
    }
  };

  const signOutOthers = async () => {
    setSigningOut(true);
    try {
      const { error } = await requireSupabase().auth.signOut({ scope: "others" });
      if (error) throw error;
      toast.success("Signed out of all other sessions");
    } catch (error) {
      toast.error("Couldn't sign out other sessions", { description: errorText(error) });
    } finally {
      setSigningOut(false);
    }
  };

  const field = (key: keyof ProfileForm, label: string) => (
    <div className="space-y-2">
      <Label htmlFor={`profile-${key}`}>{label}</Label>
      <Input
        id={`profile-${key}`}
        value={form?.[key] ?? ""}
        onChange={(e) => setForm((f) => (f ? { ...f, [key]: e.target.value } : f))}
        required={key === "name"}
        maxLength={100}
      />
    </div>
  );

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Profile</h1>
        <p className="mt-1 text-sm text-muted-foreground">Manage your personal information.</p>
      </div>

      {/* Avatar & identity card */}
      <Card className="border-border/80 shadow-sm">
        <CardContent className="p-6">
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
            <UserAvatar user={currentUser} size="lg" />

            <div className="min-w-0 flex-1 text-center sm:text-left">
              <h2 className="text-lg font-semibold">{currentUser.name}</h2>
              <p className="text-sm text-muted-foreground">{currentUser.title}</p>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-3 text-xs text-muted-foreground sm:justify-start">
                <span className="flex items-center gap-1">
                  <Mail className="size-3" /> {currentUser.email}
                </span>
                <span className="flex items-center gap-1">
                  <Clock className="size-3" /> {currentUser.timezone}
                </span>
                <span className="flex items-center gap-1">
                  <Shield className="size-3" />
                  <span className="rounded-full bg-brand-soft px-2 py-0.5 text-brand font-medium">
                    {currentUser.role}
                  </span>
                </span>
              </div>
            </div>

            {!form && (
              <Button variant="outline" size="sm" onClick={startEdit} className="gap-1.5 shrink-0">
                <Edit3 className="size-3.5" /> Edit
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Edit form */}
      {form && (
        <Card className="border-brand/20 border shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Edit Profile</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={save} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                {field("name", "Full name")}
                {field("title", "Job title")}
              </div>
              {field("timezone", "Timezone")}
              <div className="flex items-center gap-2 pt-2">
                <Button type="submit" disabled={saving} className="gap-1.5">
                  <Check className="size-4" /> Save changes
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setForm(null)}
                  className="gap-1.5"
                >
                  <X className="size-4" /> Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Security section */}
      <Card className="border-border/80 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Security</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Password</p>
              <p className="text-xs text-muted-foreground">We'll email you a reset link.</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={sendingReset}
              onClick={() => void changePassword()}
            >
              Change password
            </Button>
          </div>
          <Separator />
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Other sessions</p>
              <p className="text-xs text-muted-foreground">
                Sign out everywhere except this browser.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={signingOut}
              onClick={() => void signOutOthers()}
            >
              Sign out others
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

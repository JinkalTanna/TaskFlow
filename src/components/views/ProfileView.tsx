import { useState } from "react";
import { Camera, Mail, MapPin, Clock, Shield, Edit3, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { useApp } from "@/lib/store";
import { UserAvatar } from "@/components/common/bits";
import { toast } from "sonner";

export function ProfileView() {
  const { currentUser } = useApp();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(currentUser.name);
  const [email, setEmail] = useState(currentUser.email);
  const [timezone, setTimezone] = useState(currentUser.timezone);

  const handleSave = () => {
    // In real app: call API
    toast.success("Profile updated successfully");
    setEditing(false);
  };

  const handleCancel = () => {
    setName(currentUser.name);
    setEmail(currentUser.email);
    setTimezone(currentUser.timezone);
    setEditing(false);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Profile</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Manage your personal information and preferences.
        </p>
      </div>

      {/* Avatar & identity card */}
      <Card className="border-border/80 shadow-sm">
        <CardContent className="p-6">
          <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
            {/* Avatar */}
            <div className="relative shrink-0">
              <UserAvatar user={currentUser} size="lg" className="!size-20 text-2xl" />
              <button
                className="absolute -bottom-1 -right-1 grid size-7 place-items-center rounded-full border-2 border-background bg-brand text-brand-foreground shadow-sm transition-colors hover:bg-brand/90"
                aria-label="Change avatar"
                onClick={() => toast.info("Avatar upload coming soon")}
              >
                <Camera className="size-3.5" />
              </button>
            </div>

            {/* Identity */}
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

            {!editing && (
              <Button variant="outline" size="sm" onClick={() => setEditing(true)} className="gap-1.5 shrink-0">
                <Edit3 className="size-3.5" /> Edit
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Edit form */}
      {editing && (
        <Card className="border-brand/20 border shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Edit Profile</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="profile-name">Full name</Label>
                <Input
                  id="profile-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-email">Email</Label>
                <Input
                  id="profile-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="profile-timezone">Timezone</Label>
              <Input
                id="profile-timezone"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2 pt-2">
              <Button onClick={handleSave} className="gap-1.5">
                <Check className="size-4" /> Save changes
              </Button>
              <Button variant="outline" onClick={handleCancel} className="gap-1.5">
                <X className="size-4" /> Cancel
              </Button>
            </div>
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
              <p className="text-xs text-muted-foreground">Last changed 3 months ago</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => toast.info("Password change email sent")}
            >
              Change password
            </Button>
          </div>
          <Separator />
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Two-factor authentication</p>
              <p className="text-xs text-muted-foreground">Not enabled</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => toast.info("2FA setup coming soon")}
            >
              Enable 2FA
            </Button>
          </div>
          <Separator />
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium">Active sessions</p>
              <p className="text-xs text-muted-foreground">1 session active</p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => toast.info("All other sessions signed out")}
            >
              Sign out others
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

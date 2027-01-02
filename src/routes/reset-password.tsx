import { useEffect, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signOutWithApi, updatePassword } from "@/lib/api";
import { PasswordStrength } from "@/components/auth/PasswordStrength";
import { newPasswordError } from "@/components/auth/validation";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [{ title: "Set a new password — TaskFlow" }] }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [state, setState] = useState<"checking" | "ready" | "loading" | "success" | "invalid">(
    "checking",
  );
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    if (!supabase) {
      setState("invalid");
      return;
    }

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" || session) {
        setState("ready");
      }
    });

    void supabase.auth.getSession().then(({ data: sessionData }) => {
      if (!active) return;
      if (sessionData.session) {
        setState("ready");
      } else {
        // Give Supabase a brief moment to parse recovery hash tokens from the URL.
        window.setTimeout(() => {
          if (active) setState((cur) => (cur === "checking" ? "invalid" : cur));
        }, 800);
      }
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const invalidPassword = newPasswordError(password);
    if (invalidPassword) {
      setError(invalidPassword);
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setError("");
    setState("loading");
    try {
      await updatePassword(password);
      setState("success");
      window.setTimeout(() => void navigate({ to: "/dashboard" }), 1200);
    } catch (updateError) {
      setState("ready");
      setError(updateError instanceof Error ? updateError.message : "Unable to update password.");
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex justify-center">
          <div className="flex items-center gap-2">
            <div className="grid size-9 place-items-center rounded-xl bg-brand text-brand-foreground font-bold text-lg shadow">
              T
            </div>
            <span className="text-lg font-semibold tracking-tight">TaskFlow</span>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-8 shadow-sm space-y-5">
          {state === "checking" && (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <Loader2 className="size-6 animate-spin text-brand" />
              <p className="text-sm text-muted-foreground">Verifying reset link…</p>
            </div>
          )}

          {state === "invalid" && (
            <div className="space-y-4 text-center">
              <h1 className="text-xl font-bold">Reset link expired</h1>
              <p className="text-sm text-muted-foreground">
                This password reset link is invalid or has expired. Request a new one to continue.
              </p>
              <Button asChild className="w-full">
                <Link to="/forgot-password">Request new link</Link>
              </Button>
            </div>
          )}

          {state === "success" && (
            <div className="space-y-4 text-center">
              <div className="mx-auto grid size-16 place-items-center rounded-full bg-success-soft">
                <CheckCircle2 className="size-8 text-success" />
              </div>
              <div className="space-y-1">
                <h1 className="text-xl font-bold">Password updated</h1>
                <p className="text-sm text-muted-foreground">Redirecting you to your workspace…</p>
              </div>
            </div>
          )}

          {(state === "ready" || state === "loading") && (
            <>
              <div className="space-y-1">
                <h1 className="text-xl font-bold">Set a new password</h1>
                <p className="text-sm text-muted-foreground">
                  Choose a strong password for your TaskFlow account.
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div className="space-y-2">
                  <Label htmlFor="reset-password">New password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="reset-password"
                      type={showPassword ? "text" : "password"}
                      placeholder="At least 8 characters"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setError("");
                      }}
                      className="pl-9 pr-10"
                      autoComplete="new-password"
                      aria-describedby={error ? "reset-error" : undefined}
                    />
                    <button
                      type="button"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                  <PasswordStrength password={password} />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="reset-confirm">Confirm password</Label>
                  <Input
                    id="reset-confirm"
                    type="password"
                    autoComplete="new-password"
                    aria-describedby={error ? "reset-error" : undefined}
                    placeholder="Repeat your new password"
                    value={confirm}
                    onChange={(e) => {
                      setConfirm(e.target.value);
                      setError("");
                    }}
                  />
                </div>

                {error && (
                  <p id="reset-error" role="alert" className="text-xs text-danger">
                    {error}
                  </p>
                )}

                <Button
                  type="submit"
                  className="w-full font-semibold"
                  size="lg"
                  disabled={state === "loading"}
                >
                  {state === "loading" ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Updating…
                    </>
                  ) : (
                    "Update password"
                  )}
                </Button>
              </form>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() =>
                    void signOutWithApi().then(() => navigate({ to: "/login", replace: true }))
                  }
                  className="inline-flex items-center justify-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="size-3.5" />
                  Cancel and sign out
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

import { useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { registerWithApi } from "@/lib/api";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";

export const Route = createFileRoute("/register")({
  component: RegisterPage,
});

function PasswordStrength({ password }: { password: string }) {
  const checks = [
    { label: "8+ characters", pass: password.length >= 8 },
    { label: "Uppercase letter", pass: /[A-Z]/.test(password) },
    { label: "Number", pass: /[0-9]/.test(password) },
    { label: "Special character", pass: /[^a-zA-Z0-9]/.test(password) },
  ];
  const score = checks.filter((c) => c.pass).length;
  const levels = ["", "bg-danger", "bg-warning", "bg-brand/70", "bg-success"];
  const labels = ["", "Weak", "Fair", "Good", "Strong"];

  if (!password) return null;

  return (
    <div className="space-y-2">
      <div className="flex gap-1">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className={cn(
              "h-1 flex-1 rounded-full transition-all",
              i <= score ? levels[score] : "bg-muted",
            )}
          />
        ))}
      </div>
      <div className="flex items-center justify-between">
        <span className="text-[11px] text-muted-foreground">
          {checks
            .filter((c) => c.pass)
            .map((c) => c.label)
            .join(" · ")}
        </span>
        <span
          className={cn(
            "text-[11px] font-medium",
            score >= 4 ? "text-success" : score >= 3 ? "text-brand" : "text-danger",
          )}
        >
          {labels[score]}
        </span>
      </div>
    </div>
  );
}

function RegisterPage() {
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [state, setState] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [confirmationPending, setConfirmationPending] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [errors, setErrors] = useState<{
    name?: string;
    email?: string;
    password?: string;
    confirm?: string;
    agreed?: string;
  }>({});

  const validate = () => {
    const e: typeof errors = {};
    if (!name.trim()) e.name = "Name is required";
    if (!email.trim()) e.email = "Email is required";
    else if (!/\S+@\S+\.\S+/.test(email)) e.email = "Enter a valid email";
    if (!password) e.password = "Password is required";
    else if (password.length < 8) e.password = "Password must be at least 8 characters";
    if (password !== confirm) e.confirm = "Passwords do not match";
    if (!agreed) e.agreed = "You must accept the terms";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setState("loading");
    try {
      const result = await registerWithApi({ name: name.trim(), email: email.trim(), password });
      if (result.needsEmailConfirmation) {
        void navigate({
          to: "/verify-otp",
          search: { email: email.trim(), type: "signup" },
        });
        return;
      }
      setConfirmationPending(false);
      setState("success");
      setTimeout(() => navigate({ to: "/dashboard" }), 1000);
      return;
    } catch (apiError) {
      setSubmitError(apiError instanceof Error ? apiError.message : "Unable to create account.");
      setState("error");
    }
  };

  return (
    <div className="flex min-h-screen lg:h-screen lg:overflow-hidden items-center justify-center bg-background px-4 py-4">
      <div className="w-full max-w-md space-y-3">
        {/* Logo */}
        <div className="flex justify-center">
          <div className="flex items-center gap-2">
            <div className="grid size-8 place-items-center rounded-xl bg-brand text-brand-foreground font-bold text-base shadow">
              T
            </div>
            <span className="text-base font-semibold tracking-tight">TaskFlow</span>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 shadow-sm space-y-4">
          <div className="space-y-0.5">
            <h1 className="text-lg font-bold tracking-tight">Create your account</h1>
            <p className="text-xs text-muted-foreground">Start your free workspace today.</p>
          </div>

          {state === "success" && (
            <div className="flex items-center gap-3 rounded-xl border border-success/30 bg-success-soft/60 px-4 py-3">
              <CheckCircle2 className="size-5 text-success shrink-0" />
              <div>
                <p className="text-sm font-medium text-success">Account created!</p>
                <p className="text-xs text-muted-foreground">
                  {confirmationPending
                    ? "Check your email to confirm the account, then sign in."
                    : "Setting up your workspace…"}
                </p>
              </div>
            </div>
          )}

          {state === "error" && (
            <div className="flex items-center gap-3 rounded-xl border border-danger/30 bg-danger-soft/60 px-3 py-2.5">
              <AlertCircle className="size-4 shrink-0 text-danger" />
              <p className="text-xs text-danger">{submitError}</p>
            </div>
          )}

          {state !== "success" && (
            <form onSubmit={handleSubmit} className="space-y-3" noValidate>
              <div className="space-y-1">
                <Label htmlFor="reg-name" className="text-xs">
                  Full name
                </Label>
                <Input
                  id="reg-name"
                  autoComplete="name"
                  placeholder="Alex Morgan"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  aria-invalid={!!errors.name}
                  className={cn("h-9", errors.name && "border-danger")}
                />
                {errors.name && <p className="text-[11px] text-danger">{errors.name}</p>}
              </div>

              <div className="space-y-1">
                <Label htmlFor="reg-email" className="text-xs">
                  Email address
                </Label>
                <Input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-invalid={!!errors.email}
                  className={cn("h-9", errors.email && "border-danger")}
                />
                {errors.email && <p className="text-[11px] text-danger">{errors.email}</p>}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="reg-password" className="text-xs">
                    Password
                  </Label>
                  <div className="relative">
                    <Input
                      id="reg-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="new-password"
                      placeholder="8+ characters"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      aria-invalid={!!errors.password}
                      className={cn("h-9 pr-9", errors.password && "border-danger")}
                    />
                    <button
                      type="button"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <EyeOff className="size-3.5" />
                      ) : (
                        <Eye className="size-3.5" />
                      )}
                    </button>
                  </div>
                  {errors.password && <p className="text-[11px] text-danger">{errors.password}</p>}
                </div>

                <div className="space-y-1">
                  <Label htmlFor="reg-confirm" className="text-xs">
                    Confirm password
                  </Label>
                  <Input
                    id="reg-confirm"
                    type="password"
                    autoComplete="new-password"
                    placeholder="Repeat password"
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    aria-invalid={!!errors.confirm}
                    className={cn("h-9", errors.confirm && "border-danger")}
                  />
                  {errors.confirm && <p className="text-[11px] text-danger">{errors.confirm}</p>}
                </div>
              </div>

              <PasswordStrength password={password} />

              <div className="space-y-1">
                <div className="flex items-start gap-2">
                  <input
                    id="reg-terms"
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => setAgreed(e.target.checked)}
                    className="mt-0.5 size-3.5 accent-brand rounded"
                  />
                  <Label
                    htmlFor="reg-terms"
                    className="text-xs font-normal cursor-pointer leading-snug"
                  >
                    I agree to the <span className="font-medium text-brand">Terms of Service</span>{" "}
                    and <span className="font-medium text-brand">Privacy Policy</span>
                  </Label>
                </div>
                {errors.agreed && <p className="text-[11px] text-danger">{errors.agreed}</p>}
              </div>

              <Button
                type="submit"
                className="w-full font-semibold h-9"
                disabled={state === "loading"}
              >
                {state === "loading" ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Creating account…
                  </>
                ) : (
                  "Create account"
                )}
              </Button>

              <div className="relative flex items-center py-0.5">
                <div className="flex-1 border-t border-border" />
                <span className="px-3 text-[11px] uppercase text-muted-foreground">or</span>
                <div className="flex-1 border-t border-border" />
              </div>

              <GoogleAuthButton
                onError={(msg) => {
                  setSubmitError(msg);
                  setState("error");
                }}
                disabled={state === "loading"}
              />
            </form>
          )}

          <p className="text-center text-xs text-muted-foreground">
            Already have an account?{" "}
            <Link to="/login" className="font-medium text-brand hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

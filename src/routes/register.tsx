import { useState } from "react";
import { Link, createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import {
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Zap,
  Sparkles,
  Bot,
  Layers,
  Users,
  Calendar,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { registerWithApi } from "@/lib/api";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { PasswordStrength } from "@/components/auth/PasswordStrength";
import { markOtpSent, redirectSearch, rememberRedirect } from "@/components/auth/flow";
import { emailError, newPasswordError } from "@/components/auth/validation";

export const Route = createFileRoute("/register")({
  validateSearch: (search: Record<string, unknown>) => redirectSearch(search["redirect"]),
  head: () => ({ meta: [{ title: "Create account — TaskFlow" }] }),
  component: RegisterPage,
});

function RegisterPage() {
  const navigate = useNavigate();
  const router = useRouter();
  const { redirect } = Route.useSearch();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [state, setState] = useState<"idle" | "loading" | "success" | "error">("idle");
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
    const invalidEmail = emailError(email);
    if (invalidEmail) e.email = invalidEmail;
    const invalidPassword = newPasswordError(password);
    if (invalidPassword) e.password = invalidPassword;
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
      rememberRedirect(redirect);
      const result = await registerWithApi({ name: name.trim(), email: email.trim(), password });
      if (result.needsEmailConfirmation) {
        markOtpSent(email);
        void navigate({
          to: "/verify-otp",
          search: { email: email.trim(), type: "signup", ...redirectSearch(redirect) },
        });
        return;
      }
      setState("success");
      router.history.replace(redirect ?? "/dashboard");
    } catch (apiError) {
      setSubmitError(apiError instanceof Error ? apiError.message : "Unable to create account.");
      setState("error");
    }
  };

  return (
    <div className="flex min-h-screen w-full lg:h-screen lg:overflow-hidden">
      {/* Left panel — compact brand showcase (desktop only) */}
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-gradient-to-br from-zinc-950 via-stone-900 to-amber-950/70 p-10 lg:flex border-r border-amber-500/10">
        {/* Ambient background glows */}
        <div className="pointer-events-none absolute -left-20 -top-20 size-80 rounded-full bg-amber-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -right-20 bottom-10 size-80 rounded-full bg-amber-600/10 blur-3xl" />
        <div className="pointer-events-none absolute top-1/2 left-1/3 size-56 rounded-full bg-yellow-500/10 blur-3xl" />

        {/* Top bar: Logo & badge */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-stone-950 font-black text-lg shadow-lg shadow-amber-500/25 ring-1 ring-amber-300/40">
              T
            </div>
            <div>
              <span className="text-lg font-bold tracking-tight text-stone-100 block leading-tight">
                TaskFlow
              </span>
              <span className="text-[10px] font-medium text-amber-400/80 tracking-wide uppercase">
                Smart Workspace
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-full border border-amber-500/20 bg-amber-950/40 px-3 py-1 text-xs font-medium text-amber-300 backdrop-blur">
            <Sparkles className="size-3.5 text-amber-400" />
            <span>Free workspace</span>
          </div>
        </div>

        {/* Central visual showcase */}
        <div className="relative z-10 my-auto space-y-5 py-4">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/20 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
              <Zap className="size-3.5 text-amber-400 fill-amber-400" />
              <span>Start in under a minute</span>
            </div>

            <p className="text-4xl font-extrabold tracking-tight text-stone-50 leading-tight">
              Calm control over <br />
              <span className="bg-gradient-to-r from-amber-200 via-amber-400 to-yellow-500 bg-clip-text text-transparent">
                complex team projects.
              </span>
            </p>

            <p className="max-w-md text-sm leading-relaxed text-stone-300/80">
              Organize projects, collaborate with teammates in real time, and keep every deadline
              visible from one sunlit workspace.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { label: "Smart Kanban", icon: Layers },
              { label: "AI Briefings", icon: Bot },
              { label: "Workload Radar", icon: Users },
              { label: "Timeline Calendar", icon: Calendar },
            ].map((f) => (
              <span
                key={f.label}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/20 bg-stone-900/50 px-3 py-1 text-xs font-medium text-stone-300 backdrop-blur"
              >
                <f.icon className="size-3.5 text-amber-400" />
                {f.label}
              </span>
            ))}
          </div>
        </div>

        <div className="relative z-10 border-t border-stone-800/80 pt-4 text-xs text-stone-400">
          Create a workspace to organize your projects and tasks.
        </div>
      </div>

      {/* Right panel — compact single-viewport form */}
      <main className="flex w-full flex-col justify-center bg-background px-6 py-5 sm:px-10 lg:w-1/2 lg:px-14">
        <div className="mx-auto w-full max-w-md space-y-3">
          {/* Mobile logo */}
          <div className="flex items-center gap-2 lg:hidden">
            <div className="grid size-8 place-items-center rounded-xl bg-brand text-brand-foreground font-bold text-base shadow">
              T
            </div>
            <span className="text-base font-semibold tracking-tight">TaskFlow</span>
          </div>

          <div className="rounded-2xl border border-border bg-card p-5 shadow-sm space-y-3.5">
            <div className="space-y-0.5">
              <h1 className="text-xl font-bold tracking-tight">Create your account</h1>
              <p className="text-xs text-muted-foreground">Start your free workspace today.</p>
            </div>

            {state === "success" && (
              <div className="flex items-center gap-3 rounded-xl border border-success/30 bg-success-soft/60 px-4 py-3">
                <CheckCircle2 className="size-5 text-success shrink-0" />
                <div>
                  <p className="text-sm font-medium text-success">Account created!</p>
                  <p className="text-xs text-muted-foreground">Setting up your workspace…</p>
                </div>
              </div>
            )}

            {state === "error" && (
              <div
                role="alert"
                className="flex items-center gap-2.5 rounded-xl border border-danger/30 bg-danger-soft/60 px-3 py-2"
              >
                <AlertCircle className="size-4 shrink-0 text-danger" />
                <p className="text-xs text-danger">{submitError}</p>
              </div>
            )}

            {state !== "success" && (
              <form onSubmit={handleSubmit} className="space-y-2.5" noValidate>
                <div className="space-y-1">
                  <Label htmlFor="reg-name" className="text-xs">
                    Full name
                  </Label>
                  <Input
                    id="reg-name"
                    aria-describedby={errors.name ? "reg-name-error" : undefined}
                    autoComplete="name"
                    placeholder="Alex Morgan"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    aria-invalid={!!errors.name}
                    className={cn("h-9", errors.name && "border-danger")}
                  />
                  {errors.name && (
                    <p id="reg-name-error" className="text-[11px] text-danger">
                      {errors.name}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <Label htmlFor="reg-email" className="text-xs">
                    Email address
                  </Label>
                  <Input
                    id="reg-email"
                    aria-describedby={errors.email ? "reg-email-error" : undefined}
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    aria-invalid={!!errors.email}
                    className={cn("h-9", errors.email && "border-danger")}
                  />
                  {errors.email && (
                    <p id="reg-email-error" className="text-[11px] text-danger">
                      {errors.email}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="reg-password" className="text-xs">
                      Password
                    </Label>
                    <div className="relative">
                      <Input
                        id="reg-password"
                        aria-describedby={errors.password ? "reg-password-error" : undefined}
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
                    {errors.password && (
                      <p id="reg-password-error" className="text-[11px] text-danger">
                        {errors.password}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label htmlFor="reg-confirm" className="text-xs">
                      Confirm password
                    </Label>
                    <Input
                      id="reg-confirm"
                      aria-describedby={errors.confirm ? "reg-confirm-error" : undefined}
                      type="password"
                      autoComplete="new-password"
                      placeholder="Repeat password"
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      aria-invalid={!!errors.confirm}
                      className={cn("h-9", errors.confirm && "border-danger")}
                    />
                    {errors.confirm && (
                      <p id="reg-confirm-error" className="text-[11px] text-danger">
                        {errors.confirm}
                      </p>
                    )}
                  </div>
                </div>

                <PasswordStrength password={password} />

                <div className="space-y-0.5 pt-0.5">
                  <div className="flex items-start gap-2">
                    <input
                      id="reg-terms"
                      aria-describedby={errors.agreed ? "reg-terms-error" : undefined}
                      type="checkbox"
                      checked={agreed}
                      onChange={(e) => setAgreed(e.target.checked)}
                      className="mt-0.5 size-3.5 accent-brand rounded"
                    />
                    <Label
                      htmlFor="reg-terms"
                      className="text-xs font-normal cursor-pointer leading-snug"
                    >
                      I agree to the{" "}
                      <Link to="/terms" className="font-medium text-brand hover:underline">
                        Terms of Service
                      </Link>{" "}
                      and{" "}
                      <Link to="/privacy" className="font-medium text-brand hover:underline">
                        Privacy Policy
                      </Link>
                    </Label>
                  </div>
                  {errors.agreed && (
                    <p id="reg-terms-error" className="text-[11px] text-danger">
                      {errors.agreed}
                    </p>
                  )}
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
                  redirect={redirect}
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
              <Link
                to="/login"
                search={redirectSearch(redirect)}
                className="font-medium text-brand hover:underline"
              >
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

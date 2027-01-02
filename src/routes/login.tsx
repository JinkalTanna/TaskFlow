import { useState } from "react";
import { useNavigate, useRouter, Link, createFileRoute } from "@tanstack/react-router";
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
import { loginWithApi, resendConfirmationEmail, sendLoginOtp } from "@/lib/api";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";
import { markOtpSent, redirectSearch, rememberRedirect } from "@/components/auth/flow";
import { emailError } from "@/components/auth/validation";

export const Route = createFileRoute("/login")({
  validateSearch: (search: Record<string, unknown>) => redirectSearch(search["redirect"]),
  head: () => ({ meta: [{ title: "Sign in — TaskFlow" }] }),
  component: LoginPage,
});

type LoginState = "idle" | "loading" | "success" | "error";

function LoginPage() {
  const navigate = useNavigate();
  const router = useRouter();
  const { redirect } = Route.useSearch();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authMode, setAuthMode] = useState<"password" | "otp">("password");
  const [state, setState] = useState<LoginState>("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [resendState, setResendState] = useState<"idle" | "sending" | "sent">("idle");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const validate = () => {
    const e: typeof errors = {};
    const invalidEmail = emailError(email);
    if (invalidEmail) e.email = invalidEmail;
    if (authMode === "password" && !password) e.password = "Password is required";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setState("loading");
    setErrorMsg("");
    try {
      if (authMode === "otp") {
        rememberRedirect(redirect);
        await sendLoginOtp(email.trim());
        markOtpSent(email);
        void navigate({
          to: "/verify-otp",
          search: { email: email.trim(), type: "email", ...redirectSearch(redirect) },
        });
        return;
      }
      await loginWithApi({ email: email.trim(), password });
      setState("success");
      router.history.replace(redirect ?? "/dashboard");
    } catch (apiError) {
      setState("error");
      setErrorMsg(apiError instanceof Error ? apiError.message : "Unable to sign in.");
    }
  };

  const handleResendConfirmation = async () => {
    if (!email.trim()) return;
    setResendState("sending");
    try {
      rememberRedirect(redirect);
      await resendConfirmationEmail(email.trim());
      markOtpSent(email);
      setResendState("sent");
      void navigate({
        to: "/verify-otp",
        search: { email: email.trim(), type: "signup", ...redirectSearch(redirect) },
      });
    } catch (resendError) {
      setErrorMsg(resendError instanceof Error ? resendError.message : "Unable to resend email.");
      setResendState("idle");
    }
  };

  const emailNotConfirmed = /email not confirmed/i.test(errorMsg);

  return (
    <div className="flex min-h-screen w-full">
      {/* Left panel — modern brand showcase (desktop only) */}
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-gradient-to-br from-zinc-950 via-stone-900 to-amber-950/70 p-12 lg:flex border-r border-amber-500/10">
        {/* Ambient background glows */}
        <div className="pointer-events-none absolute -left-20 -top-20 size-96 rounded-full bg-amber-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -right-20 bottom-10 size-96 rounded-full bg-amber-600/10 blur-3xl" />
        <div className="pointer-events-none absolute top-1/2 left-1/3 size-64 rounded-full bg-yellow-500/10 blur-3xl" />

        {/* Top bar: Logo & Version pill */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-stone-950 font-black text-xl shadow-lg shadow-amber-500/25 ring-1 ring-amber-300/40">
              T
            </div>
            <div>
              <span className="text-xl font-bold tracking-tight text-stone-100 block">
                TaskFlow
              </span>
              <span className="text-[10px] font-medium text-amber-400/80 tracking-wide uppercase">
                Smart Workspace
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-full border border-amber-500/20 bg-amber-950/40 px-3 py-1 text-xs font-medium text-amber-300 backdrop-blur">
            <Sparkles className="size-3.5 text-amber-400" />
            <span>Workspace management</span>
          </div>
        </div>

        {/* Central visual showcase */}
        <div className="relative z-10 my-auto space-y-7 py-6">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/20 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
              <Zap className="size-3.5 text-amber-400 fill-amber-400" />
              <span>Next-Gen Project Orchestration</span>
            </div>

            <p className="text-4xl font-extrabold tracking-tight text-stone-50 lg:text-5xl leading-tight">
              Calm control over <br />
              <span className="bg-gradient-to-r from-amber-200 via-amber-400 to-yellow-500 bg-clip-text text-transparent">
                complex team projects.
              </span>
            </p>

            <p className="max-w-md text-sm leading-relaxed text-stone-300/80">
              Transform chaos into clarity. Real-time Kanban boards, intelligent AI briefing
              assistants, and team workload insights in one seamless space.
            </p>
          </div>

          {/* Feature Pills */}
          <div className="flex flex-wrap gap-2 pt-1">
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

        <div className="relative z-10 border-t border-stone-800/80 pt-5 text-xs text-stone-400">
          Create a workspace to organize your projects and tasks.
        </div>
      </div>

      {/* Right panel — form */}
      <main className="flex w-full flex-col justify-center px-6 py-12 sm:px-10 lg:w-1/2 lg:px-16">
        {/* Mobile logo */}
        <div className="mb-8 flex items-center gap-2 lg:hidden">
          <div className="grid size-8 place-items-center rounded-xl bg-brand text-brand-foreground font-bold shadow">
            T
          </div>
          <span className="text-base font-semibold tracking-tight">TaskFlow</span>
        </div>

        <div className="mx-auto w-full max-w-sm space-y-7">
          {/* Header */}
          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold tracking-tight">
              {state === "success" ? "Welcome back! 👋" : "Sign in to your account"}
            </h1>
            <p className="text-sm text-muted-foreground">
              {state === "success"
                ? "Redirecting you to your dashboard…"
                : authMode === "otp"
                  ? "Enter your email to receive a 6-digit login code"
                  : "Enter your credentials to continue"}
            </p>
          </div>

          {/* Success state */}
          {state === "success" && (
            <div className="flex items-center gap-3 rounded-xl border border-success/30 bg-success-soft/60 px-4 py-4">
              <CheckCircle2 className="size-5 text-success shrink-0" />
              <div>
                <p className="text-sm font-medium text-success">Login successful</p>
                <p className="text-xs text-muted-foreground">Redirecting to dashboard…</p>
              </div>
            </div>
          )}

          {/* Error state */}
          {state === "error" && (
            <div
              id="login-error"
              role="alert"
              className="flex items-start gap-3 rounded-xl border border-danger/30 bg-danger-soft/60 px-4 py-4"
            >
              <AlertCircle className="mt-0.5 size-5 text-danger shrink-0" />
              <div>
                <p className="text-sm font-medium text-danger">
                  {emailNotConfirmed ? "Confirm your email" : "Couldn't sign in"}
                </p>
                <p className="text-xs text-muted-foreground">{errorMsg}</p>
                {emailNotConfirmed && (
                  <Button
                    type="button"
                    variant="link"
                    className="mt-1 h-auto p-0 text-xs text-brand"
                    disabled={resendState === "sending" || resendState === "sent"}
                    onClick={handleResendConfirmation}
                  >
                    {resendState === "sending"
                      ? "Sending 6-digit OTP…"
                      : resendState === "sent"
                        ? "Redirecting to OTP screen…"
                        : "Verify email with 6-digit OTP"}
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Form */}
          {state !== "success" && (
            <form
              onSubmit={handleSubmit}
              className="space-y-5"
              aria-describedby={state === "error" ? "login-error" : undefined}
              noValidate
            >
              <div className="space-y-2">
                <Label htmlFor="login-email">Email address</Label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errors.email) setErrors(({ email, ...rest }) => rest);
                    if (state === "error") setState("idle");
                  }}
                  className={cn(errors.email && "border-danger focus-visible:ring-danger")}
                  aria-invalid={!!errors.email}
                  aria-describedby={errors.email ? "login-email-error" : undefined}
                />
                {errors.email && (
                  <p id="login-email-error" className="text-xs text-danger">
                    {errors.email}
                  </p>
                )}
              </div>

              {authMode === "password" && (
                <>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="login-password">Password</Label>
                      <Link to="/forgot-password" className="text-xs text-brand hover:underline">
                        Forgot password?
                      </Link>
                    </div>
                    <div className="relative">
                      <Input
                        id="login-password"
                        type={showPassword ? "text" : "password"}
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (errors.password) setErrors(({ password, ...rest }) => rest);
                          if (state === "error") setState("idle");
                        }}
                        className={cn(
                          "pr-10",
                          errors.password && "border-danger focus-visible:ring-danger",
                        )}
                        aria-invalid={!!errors.password}
                        aria-describedby={errors.password ? "login-password-error" : undefined}
                      />
                      <button
                        type="button"
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                        onClick={() => setShowPassword(!showPassword)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                    {errors.password && (
                      <p id="login-password-error" className="text-xs text-danger">
                        {errors.password}
                      </p>
                    )}
                  </div>
                </>
              )}

              <Button
                type="submit"
                className="w-full gap-2 font-semibold"
                disabled={state === "loading"}
                size="lg"
              >
                {state === "loading" ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    {authMode === "otp" ? "Sending code…" : "Signing in…"}
                  </>
                ) : (
                  <>
                    <Zap className="size-4" />
                    {authMode === "otp" ? "Send 6-digit OTP" : "Sign in"}
                  </>
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                className="w-full font-medium"
                disabled={state === "loading"}
                onClick={() => {
                  setAuthMode(authMode === "password" ? "otp" : "password");
                  setErrors({});
                  if (state === "error") setState("idle");
                }}
              >
                {authMode === "password" ? "Login with OTP" : "Login with password instead"}
              </Button>

              <div className="relative flex items-center py-1">
                <div className="flex-1 border-t border-border" />
                <span className="px-3 text-xs uppercase text-muted-foreground">or</span>
                <div className="flex-1 border-t border-border" />
              </div>

              <GoogleAuthButton
                redirect={redirect}
                onError={(msg) => {
                  setErrorMsg(msg);
                  setState("error");
                }}
                disabled={state === "loading"}
              />
            </form>
          )}

          {/* Demo hint */}

          {/* Register link */}
          <p className="text-center text-sm text-muted-foreground">
            Don't have an account?{" "}
            <Link
              to="/register"
              search={redirectSearch(redirect)}
              className="font-medium text-brand hover:underline"
            >
              Create account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}

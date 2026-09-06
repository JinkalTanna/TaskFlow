import { useState } from "react";
import { useNavigate, Link, createFileRoute } from "@tanstack/react-router";
import { Eye, EyeOff, Loader2, CheckCircle2, AlertCircle, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/login")({
  component: LoginPage,
});

type LoginState = "idle" | "loading" | "success" | "error";

function LoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("jinkal@taskflowstudio.com");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [state, setState] = useState<LoginState>("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});

  const validate = () => {
    const e: typeof errors = {};
    if (!email.trim()) e.email = "Email is required";
    else if (!/\S+@\S+\.\S+/.test(email)) e.email = "Enter a valid email";
    if (!password) e.password = "Password is required";
    else if (password.length < 6) e.password = "Password must be at least 6 characters";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    setState("loading");
    await new Promise((r) => setTimeout(r, 1400));

    // Mock auth: accept any password for demo email
    if (email === "jinkal@taskflowstudio.com") {
      setState("success");
      setTimeout(() => navigate({ to: "/dashboard" }), 800);
    } else {
      setState("error");
      setErrorMsg("Invalid credentials. Try jinkal@taskflowstudio.com with any password.");
    }
  };

  return (
    <div className="flex min-h-screen w-full">
      {/* Left panel — brand panel (desktop only) */}
      <div className="hidden w-1/2 flex-col justify-between bg-gradient-to-br from-[#1A1200] via-[#2A1E00] to-[#3A2A00] p-12 lg:flex">
        {/* Logo */}
        <div className="flex items-center gap-3">
          <div className="grid size-9 place-items-center rounded-xl bg-brand text-brand-foreground font-bold text-lg shadow-lg">
            T
          </div>
          <span className="text-lg font-semibold text-amber-100 tracking-tight">TaskFlow Pro</span>
        </div>

        {/* Central brand copy */}
        <div className="space-y-8">
          {/* Decorative amber glow */}
          <div className="relative">
            <div className="absolute -top-4 -left-4 size-32 rounded-full bg-amber-400/10 blur-3xl" />
            <div className="absolute -bottom-8 left-20 size-24 rounded-full bg-amber-300/8 blur-2xl" />

            <h1 className="relative text-4xl font-bold leading-snug tracking-tight text-amber-50 lg:text-5xl">
              Calm control<br />
              over complex<br />
              <span className="text-brand">work.</span>
            </h1>
          </div>

          <p className="max-w-sm text-base leading-relaxed text-amber-200/70">
            The project management workspace designed for focused teams. Warm, intelligent, and
            built to help you ship.
          </p>

          {/* Feature pills */}
          <div className="flex flex-wrap gap-2">
            {["Smart Tasks", "Kanban Board", "AI Assistant", "Team Workload", "Analytics"].map(
              (feature) => (
                <span
                  key={feature}
                  className="rounded-full border border-amber-700/30 bg-amber-900/40 px-3 py-1 text-xs font-medium text-amber-200/80 backdrop-blur"
                >
                  {feature}
                </span>
              ),
            )}
          </div>
        </div>

        {/* Bottom quote */}
        <div className="space-y-1">
          <p className="text-sm italic text-amber-200/50">
            "Modern productivity software touched by warm sunlight."
          </p>
          <p className="text-xs text-amber-700/60">TaskFlow Studio · Pro plan</p>
        </div>
      </div>

      {/* Right panel — form */}
      <div className="flex w-full flex-col justify-center px-6 py-12 sm:px-10 lg:w-1/2 lg:px-16">
        {/* Mobile logo */}
        <div className="mb-8 flex items-center gap-2 lg:hidden">
          <div className="grid size-8 place-items-center rounded-xl bg-brand text-brand-foreground font-bold shadow">
            T
          </div>
          <span className="text-base font-semibold tracking-tight">TaskFlow Pro</span>
        </div>

        <div className="mx-auto w-full max-w-sm space-y-7">
          {/* Header */}
          <div className="space-y-1.5">
            <h2 className="text-2xl font-bold tracking-tight">
              {state === "success" ? "Welcome back! 👋" : "Sign in to your account"}
            </h2>
            <p className="text-sm text-muted-foreground">
              {state === "success"
                ? "Redirecting you to your dashboard…"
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
            <div className="flex items-start gap-3 rounded-xl border border-danger/30 bg-danger-soft/60 px-4 py-4">
              <AlertCircle className="mt-0.5 size-5 text-danger shrink-0" />
              <div>
                <p className="text-sm font-medium text-danger">Invalid credentials</p>
                <p className="text-xs text-muted-foreground">{errorMsg}</p>
              </div>
            </div>
          )}

          {/* Form */}
          {state !== "success" && (
            <form onSubmit={handleSubmit} className="space-y-5" noValidate>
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

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="login-password">Password</Label>
                  <Link
                    to="/forgot-password"
                    className="text-xs text-brand hover:underline"
                  >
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
                    className={cn("pr-10", errors.password && "border-danger focus-visible:ring-danger")}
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

              {/* Remember me */}
              <div className="flex items-center gap-2">
                <input
                  id="login-remember"
                  type="checkbox"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="size-4 accent-brand rounded"
                />
                <Label htmlFor="login-remember" className="text-sm font-normal cursor-pointer">
                  Remember me for 30 days
                </Label>
              </div>

              <Button
                type="submit"
                className="w-full gap-2 font-semibold"
                disabled={state === "loading"}
                size="lg"
              >
                {state === "loading" ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    Signing in…
                  </>
                ) : (
                  <>
                    <Zap className="size-4" />
                    Sign in
                  </>
                )}
              </Button>
            </form>
          )}

          {/* Demo hint */}
          <div className="rounded-lg border border-brand/20 bg-brand-soft/30 px-4 py-3 text-xs text-muted-foreground">
            <span className="font-semibold text-brand">Demo: </span>
            Use <code className="rounded bg-brand-soft px-1 py-0.5 text-brand">jinkal@taskflowstudio.com</code> with any password.
          </div>

          {/* Register link */}
          <p className="text-center text-sm text-muted-foreground">
            Don't have an account?{" "}
            <Link to="/register" className="font-medium text-brand hover:underline">
              Create one free
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

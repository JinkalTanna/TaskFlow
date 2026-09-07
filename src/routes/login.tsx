import { useState } from "react";
import { useNavigate, Link, createFileRoute } from "@tanstack/react-router";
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
  Star,
} from "lucide-react";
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
              <span className="text-xl font-bold tracking-tight text-stone-100 block">TaskFlow</span>
              <span className="text-[10px] font-medium text-amber-400/80 tracking-wide uppercase">Smart Workspace</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 rounded-full border border-amber-500/20 bg-amber-950/40 px-3 py-1 text-xs font-medium text-amber-300 backdrop-blur">
            <Sparkles className="size-3.5 text-amber-400" />
            <span>AI-Powered v2.4</span>
          </div>
        </div>

        {/* Central visual showcase */}
        <div className="relative z-10 my-auto space-y-7 py-6">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/20 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
              <Zap className="size-3.5 text-amber-400 fill-amber-400" />
              <span>Next-Gen Project Orchestration</span>
            </div>

            <h1 className="text-4xl font-extrabold tracking-tight text-stone-50 lg:text-5xl leading-tight">
              Calm control over <br />
              <span className="bg-gradient-to-r from-amber-200 via-amber-400 to-yellow-500 bg-clip-text text-transparent">
                complex team projects.
              </span>
            </h1>

            <p className="max-w-md text-sm leading-relaxed text-stone-300/80">
              Transform chaos into clarity. Real-time Kanban boards, intelligent AI briefing assistants, and automated team workload balancing in one seamless space.
            </p>
          </div>

          {/* Interactive Mockup Widget Showcase */}
          <div className="relative rounded-2xl border border-amber-500/20 bg-stone-900/60 p-5 shadow-2xl backdrop-blur-md space-y-4">
            {/* Widget Header */}
            <div className="flex items-center justify-between border-b border-stone-800/80 pb-3">
              <div className="flex items-center gap-2">
                <span className="size-2.5 rounded-full bg-emerald-400 animate-pulse" />
                <span className="text-xs font-semibold text-stone-200">Sprint 14 • Q3 Product Launch</span>
              </div>
              <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-mono font-medium text-amber-300 border border-amber-500/30">
                84% Completed
              </span>
            </div>

            {/* Simulated Live Task Card */}
            <div className="rounded-xl border border-stone-800 bg-stone-950/80 p-3.5 shadow-md flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-amber-500/15 text-amber-400 font-bold text-xs">
                  TF
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-stone-100 truncate">Implement AI Workflow Engine</p>
                  <p className="text-[10px] text-stone-400">Assigned to Rahul M. • High Priority</p>
                </div>
              </div>
              <span className="shrink-0 rounded-md bg-emerald-950/60 border border-emerald-500/30 px-2 py-1 text-[10px] font-semibold text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="size-3" /> Ready
              </span>
            </div>

            {/* AI Assistant Insight Floating Bar */}
            <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-gradient-to-r from-amber-950/50 via-stone-900/90 to-amber-950/30 p-3 text-xs text-amber-200 shadow-lg">
              <Bot className="size-4 shrink-0 text-amber-400" />
              <span className="flex-1 truncate text-[11px]">
                <strong className="text-amber-300">TaskFlow AI:</strong> "Sprint velocity up by 32%. No active blockers."
              </span>
              <span className="rounded-full bg-amber-400/20 px-2 py-0.5 text-[9px] font-bold text-amber-300">LIVE</span>
            </div>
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

        {/* Bottom stats / proof footer */}
        <div className="relative z-10 flex items-center justify-between border-t border-stone-800/80 pt-5">
          <div className="flex items-center gap-3">
            <div className="flex -space-x-2">
              {["#F59E0B", "#3B82F6", "#10B981", "#8B5CF6"].map((color, idx) => (
                <div
                  key={idx}
                  className="grid size-7 place-items-center rounded-full border-2 border-stone-950 text-[10px] font-bold text-white shadow"
                  style={{ backgroundColor: color }}
                >
                  {["JM", "RM", "NK", "AM"][idx]}
                </div>
              ))}
            </div>
            <div>
              <div className="flex items-center gap-1 text-xs font-bold text-stone-200">
                <Star className="size-3 text-amber-400 fill-amber-400" /> 4.9/5 Rating
              </div>
              <p className="text-[10px] text-stone-400">Trusted by 500+ product teams</p>
            </div>
          </div>

          <span className="text-[11px] font-medium text-stone-400">TaskFlow Studio</span>
        </div>
      </div>

      {/* Right panel — form */}
      <div className="flex w-full flex-col justify-center px-6 py-12 sm:px-10 lg:w-1/2 lg:px-16">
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

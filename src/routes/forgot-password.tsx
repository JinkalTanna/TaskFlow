import { useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { OtpVerificationCard } from "@/components/auth/OtpVerificationCard";
import { sendRecoveryOtp, updatePassword, verifyRecoveryOtp } from "@/lib/api";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/forgot-password")({
  component: ForgotPasswordPage,
});

function PasswordStrengthBar({ password }: { password: string }) {
  const checks = [
    password.length >= 8,
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^a-zA-Z0-9]/.test(password),
  ];
  const score = checks.filter(Boolean).length;
  const colors = ["", "bg-danger", "bg-warning", "bg-brand/70", "bg-success"];
  const labels = ["", "Weak", "Fair", "Good", "Strong"];
  if (!password) return null;

  return (
    <div className="space-y-1">
      <div className="flex gap-1">
        {[1, 2, 3, 4].map((level) => (
          <div
            key={level}
            className={cn("h-1 flex-1 rounded-full", level <= score ? colors[score] : "bg-muted")}
          />
        ))}
      </div>
      <p className="text-[11px] text-muted-foreground">
        Strength: <strong className="text-foreground">{labels[score]}</strong>
      </p>
    </div>
  );
}

function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<"email" | "otp" | "reset" | "done">("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setError("Email is required");
      return;
    }
    if (!/\S+@\S+\.\S+/.test(email)) {
      setError("Enter a valid email address");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await sendRecoveryOtp(email.trim());
      setStep("otp");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to send recovery OTP.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (code: string) => {
    await verifyRecoveryOtp(email.trim(), code);
    setStep("reset");
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setError("");
    setLoading(true);
    try {
      await updatePassword(password);
      setStep("done");
      window.setTimeout(() => void navigate({ to: "/login" }), 1500);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to reset password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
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
          {step === "email" && (
            <>
              <div className="space-y-1">
                <h1 className="text-xl font-bold">Reset password with OTP</h1>
                <p className="text-sm text-muted-foreground">
                  Enter your email and we&apos;ll send a 6-digit verification code.
                </p>
              </div>

              <form onSubmit={(e) => void handleSendOtp(e)} className="space-y-4" noValidate>
                <div className="space-y-2">
                  <Label htmlFor="forgot-email">Email address</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="forgot-email"
                      type="email"
                      placeholder="you@example.com"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        setError("");
                      }}
                      className="pl-9"
                    />
                  </div>
                  {error && <p className="text-xs text-danger">{error}</p>}
                </div>

                <Button type="submit" className="w-full font-semibold" size="lg" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Sending OTP…
                    </>
                  ) : (
                    "Send 6-digit OTP"
                  )}
                </Button>
              </form>

              <div className="text-center">
                <Link
                  to="/login"
                  className="flex items-center justify-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="size-3.5" />
                  Back to sign in
                </Link>
              </div>
            </>
          )}

          {step === "otp" && (
            <OtpVerificationCard
              email={email.trim()}
              title="Enter recovery code"
              onVerify={handleVerifyOtp}
              onResend={() => sendRecoveryOtp(email.trim())}
              onChangeEmail={() => setStep("email")}
              submitLabel="Verify recovery OTP"
            />
          )}

          {step === "reset" && (
            <>
              <div className="space-y-1">
                <h1 className="text-xl font-bold">Set a new password</h1>
                <p className="text-sm text-muted-foreground">
                  Choose a strong new password for your account.
                </p>
              </div>

              <form onSubmit={(e) => void handleResetPassword(e)} className="space-y-4" noValidate>
                <div className="space-y-2">
                  <Label htmlFor="recovery-password">New password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="recovery-password"
                      type={showPassword ? "text" : "password"}
                      placeholder="At least 8 characters"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        setError("");
                      }}
                      className="pl-9 pr-10"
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
                  <PasswordStrengthBar password={password} />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="recovery-confirm">Confirm password</Label>
                  <Input
                    id="recovery-confirm"
                    type="password"
                    placeholder="Repeat new password"
                    value={confirm}
                    onChange={(e) => {
                      setConfirm(e.target.value);
                      setError("");
                    }}
                  />
                </div>

                {error && <p className="text-xs text-danger">{error}</p>}

                <Button type="submit" className="w-full font-semibold" size="lg" disabled={loading}>
                  {loading ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Updating…
                    </>
                  ) : (
                    "Reset password"
                  )}
                </Button>
              </form>
            </>
          )}

          {step === "done" && (
            <div className="space-y-4 text-center">
              <div className="mx-auto grid size-16 place-items-center rounded-full bg-success-soft">
                <CheckCircle2 className="size-8 text-success" />
              </div>
              <div className="space-y-1">
                <h1 className="text-xl font-bold">Password reset!</h1>
                <p className="text-sm text-muted-foreground">
                  Your password has been updated. Redirecting to sign in…
                </p>
              </div>
              <Link to="/login" className="text-sm font-medium text-brand hover:underline">
                Go to sign in
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

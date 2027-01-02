import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { CheckCircle2 } from "lucide-react";
import { OtpVerificationCard } from "@/components/auth/OtpVerificationCard";
import { resendConfirmationEmail, sendLoginOtp, verifyLoginOtp, verifySignupOtp } from "@/lib/api";
import { redirectSearch, rememberRedirect, takeRedirect, wasOtpSent } from "@/components/auth/flow";

type VerifySearch = {
  email?: string;
  type?: "signup" | "email";
  redirect?: string;
};

export const Route = createFileRoute("/verify-otp")({
  validateSearch: (search: Record<string, unknown>): VerifySearch => ({
    ...(typeof search["email"] === "string" ? { email: search["email"] } : {}),
    ...(search["type"] === "email" ? { type: "email" } : { type: "signup" }),
    ...redirectSearch(search["redirect"]),
  }),
  head: () => ({ meta: [{ title: "Verify your code — TaskFlow" }] }),
  component: VerifyOtpPage,
});

function VerifyOtpPage() {
  const navigate = useNavigate();
  const router = useRouter();
  const { email = "", type = "signup", redirect } = Route.useSearch();
  const [verified, setVerified] = useState(false);
  // null until checked: opening this page directly doesn't send a code.
  const [sent, setSent] = useState<boolean | null>(null);

  useEffect(() => setSent(wasOtpSent(email)), [email]);

  const handleVerify = async (code: string) => {
    if (type === "email") {
      await verifyLoginOtp(email, code);
    } else {
      await verifySignupOtp(email, code);
    }
    setVerified(true);
    const stored = takeRedirect();
    const target = redirect ?? stored ?? "/dashboard";
    window.setTimeout(() => router.history.replace(target), 800);
  };

  const handleResend = async () => {
    rememberRedirect(redirect);
    if (type === "email") {
      await sendLoginOtp(email);
    } else {
      await resendConfirmationEmail(email);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="flex justify-center">
          <div className="flex items-center gap-2">
            <div className="grid size-9 place-items-center rounded-xl bg-brand text-brand-foreground font-bold text-lg shadow">
              T
            </div>
            <span className="text-lg font-semibold tracking-tight">TaskFlow</span>
          </div>
        </div>

        <div className="rounded-2xl border border-border bg-card p-8 shadow-sm">
          {!email ? (
            <div className="space-y-4 text-center">
              <h1 className="text-xl font-bold">Missing email address</h1>
              <p className="text-sm text-muted-foreground">
                Please start from the sign-up or sign-in page to receive a verification code.
              </p>
              <div className="flex justify-center gap-3 text-sm font-medium">
                <Link to="/register" className="text-brand hover:underline">
                  Create account
                </Link>
                <span className="text-muted-foreground">·</span>
                <Link to="/login" className="text-brand hover:underline">
                  Sign in
                </Link>
              </div>
            </div>
          ) : verified ? (
            <div className="space-y-4 py-4 text-center">
              <div className="mx-auto grid size-14 place-items-center rounded-full bg-success-soft">
                <CheckCircle2 className="size-7 text-success" />
              </div>
              <div className="space-y-1">
                <h1 className="text-xl font-bold">Email verified!</h1>
                <p className="text-sm text-muted-foreground">
                  Taking you to your TaskFlow workspace…
                </p>
              </div>
            </div>
          ) : sent === null ? null : (
            <OtpVerificationCard
              email={email}
              {...(sent
                ? {}
                : {
                    initialCooldownSeconds: 0,
                    description: `Enter the 6-digit code from your email for ${email}, or request a new one.`,
                  })}
              title={type === "email" ? "Sign in with OTP" : "Verify your email"}
              onVerify={handleVerify}
              onResend={handleResend}
              onChangeEmail={() =>
                void navigate({
                  to: type === "email" ? "/login" : "/register",
                  search: redirectSearch(redirect),
                })
              }
              submitLabel={type === "email" ? "Verify & Sign in" : "Verify Email"}
            />
          )}
        </div>
      </div>
    </main>
  );
}

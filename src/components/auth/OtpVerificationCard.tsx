import { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@/components/ui/input-otp";

export function OtpVerificationCard({
  email,
  title = "Enter verification code",
  description,
  onVerify,
  onResend,
  onChangeEmail,
  cooldownSeconds = 60,
  initialCooldownSeconds,
  submitLabel = "Verify OTP",
}: {
  email: string;
  title?: string;
  description?: string;
  onVerify: (code: string) => Promise<void>;
  onResend: () => Promise<void>;
  onChangeEmail?: () => void;
  cooldownSeconds?: number;
  /** Wait before the first resend; defaults to `cooldownSeconds`. */
  initialCooldownSeconds?: number;
  submitLabel?: string;
}) {
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(initialCooldownSeconds ?? cooldownSeconds);
  const [error, setError] = useState("");
  const [resendSuccess, setResendSuccess] = useState(false);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [secondsLeft]);

  const handleVerify = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = code.replace(/\D/g, "");
    if (cleaned.length !== 6) {
      setError("Please enter the complete 6-digit code.");
      return;
    }
    setError("");
    setResendSuccess(false);
    setVerifying(true);
    try {
      await onVerify(cleaned);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid or expired code.");
    } finally {
      setVerifying(false);
    }
  };

  const handleResend = async () => {
    if (secondsLeft > 0 || resending) return;
    setError("");
    setResendSuccess(false);
    setResending(true);
    try {
      await onResend();
      setCode("");
      setSecondsLeft(cooldownSeconds);
      setResendSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to resend OTP.");
    } finally {
      setResending(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleVerify(e)} className="space-y-5" noValidate>
      <div className="space-y-1 text-center">
        <h1 className="text-xl font-bold tracking-tight">{title}</h1>
        <p className="text-sm text-muted-foreground">
          {description ?? (
            <>
              We sent a 6-digit code to <strong className="text-foreground">{email}</strong>
            </>
          )}
        </p>
      </div>

      <div className="flex justify-center">
        <InputOTP
          id="otp-code"
          name="otp"
          aria-label="6-digit verification code"
          aria-describedby={error ? "otp-error" : undefined}
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(val) => {
            setCode(val.replace(/\D/g, ""));
            if (error) setError("");
          }}
          disabled={verifying}
        >
          <InputOTPGroup>
            <InputOTPSlot index={0} className="h-11 w-11 text-base font-semibold" />
            <InputOTPSlot index={1} className="h-11 w-11 text-base font-semibold" />
            <InputOTPSlot index={2} className="h-11 w-11 text-base font-semibold" />
          </InputOTPGroup>
          <InputOTPSeparator />
          <InputOTPGroup>
            <InputOTPSlot index={3} className="h-11 w-11 text-base font-semibold" />
            <InputOTPSlot index={4} className="h-11 w-11 text-base font-semibold" />
            <InputOTPSlot index={5} className="h-11 w-11 text-base font-semibold" />
          </InputOTPGroup>
        </InputOTP>
      </div>

      {error && (
        <div
          id="otp-error"
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-soft/60 px-3 py-2.5 text-xs text-danger"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {resendSuccess && (
        <div className="flex items-center gap-2 rounded-lg border border-success/30 bg-success-soft/60 px-3 py-2 text-xs text-success">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>A fresh 6-digit code was sent to your inbox.</span>
        </div>
      )}

      <Button
        type="submit"
        className="w-full gap-2 font-semibold"
        size="lg"
        disabled={verifying || code.length < 6}
      >
        {verifying ? (
          <>
            <Loader2 className="size-4 animate-spin" />
            Verifying…
          </>
        ) : (
          submitLabel
        )}
      </Button>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <button
          type="button"
          onClick={() => void handleResend()}
          disabled={secondsLeft > 0 || resending}
          className="inline-flex items-center gap-1 font-medium text-brand hover:underline disabled:cursor-not-allowed disabled:text-muted-foreground disabled:no-underline"
        >
          <RefreshCw className={resending ? "size-3 animate-spin" : "size-3"} />
          {resending
            ? "Sending…"
            : secondsLeft > 0
              ? `Resend OTP in ${secondsLeft}s`
              : "Resend OTP"}
        </button>

        {onChangeEmail && (
          <button
            type="button"
            onClick={onChangeEmail}
            className="font-medium text-muted-foreground hover:text-foreground hover:underline"
          >
            Change email
          </button>
        )}
      </div>
    </form>
  );
}

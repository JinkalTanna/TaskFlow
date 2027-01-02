import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signInWithGoogle } from "@/lib/api";
import { rememberRedirect } from "@/components/auth/flow";

export function GoogleAuthButton({
  label = "Continue with Google",
  onError,
  disabled,
  redirect,
}: {
  label?: string;
  onError?: (message: string) => void;
  disabled?: boolean;
  /** Where to land after Google returns to the callback page. */
  redirect?: string | undefined;
}) {
  const [loading, setLoading] = useState(false);

  const handleClick = async () => {
    setLoading(true);
    try {
      rememberRedirect(redirect);
      await signInWithGoogle();
    } catch (error) {
      setLoading(false);
      onError?.(error instanceof Error ? error.message : "Unable to start Google sign-in.");
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="lg"
      className="w-full gap-2.5 font-medium"
      disabled={disabled || loading}
      onClick={() => void handleClick()}
    >
      {loading ? (
        <Loader2 className="size-4 animate-spin" />
      ) : (
        <svg className="size-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.27v3.11A12 12 0 0 0 12 24z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.3a7.18 7.18 0 0 1 0-4.6V6.59H1.27a12 12 0 0 0 0 10.82l4.01-3.11z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.59l4.01 3.11C6.23 6.86 8.88 4.75 12 4.75z"
          />
        </svg>
      )}
      {label}
    </Button>
  );
}

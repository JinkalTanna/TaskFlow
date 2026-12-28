import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { markApiSessionActive } from "@/lib/api";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/auth/callback")({
  component: AuthCallbackPage,
});

function AuthCallbackPage() {
  const navigate = useNavigate();
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    const handleCallback = async () => {
      const params = new URLSearchParams(window.location.search);
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const oauthError = params.get("error") ?? hashParams.get("error");
      const oauthDescription =
        params.get("error_description") ?? hashParams.get("error_description");

      if (oauthError) {
        if (!active) return;
        setError(
          oauthError === "access_denied"
            ? "Google sign-in was cancelled."
            : oauthDescription || "Unable to complete Google authentication.",
        );
        return;
      }

      if (!supabase) {
        if (active) setError("TaskFlow is not connected to Supabase yet.");
        return;
      }

      // Exchange PKCE code when present, otherwise read the parsed session.
      const code = params.get("code");
      if (code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
        if (exchangeError) {
          if (active) setError(exchangeError.message);
          return;
        }
      }

      const { data, error: sessionError } = await supabase.auth.getSession();
      if (!active) return;

      if (sessionError || !data.session) {
        setError(sessionError?.message ?? "No authenticated session was returned by Google.");
        return;
      }

      markApiSessionActive();
      void navigate({ to: "/dashboard", replace: true });
    };

    void handleCallback();

    return () => {
      active = false;
    };
  }, [navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-8 text-center shadow-sm space-y-4">
        {error ? (
          <>
            <div className="mx-auto grid size-12 place-items-center rounded-full bg-danger-soft text-danger">
              <AlertCircle className="size-6" />
            </div>
            <h1 className="text-lg font-semibold">Sign-in could not be completed</h1>
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button asChild className="w-full">
              <Link to="/login">Back to sign in</Link>
            </Button>
          </>
        ) : (
          <>
            <Loader2 className="mx-auto size-7 animate-spin text-brand" />
            <h1 className="text-base font-semibold">Signing you in with Google…</h1>
            <p className="text-xs text-muted-foreground">Setting up your TaskFlow workspace.</p>
          </>
        )}
      </div>
    </div>
  );
}

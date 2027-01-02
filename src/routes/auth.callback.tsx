import { useEffect, useState } from "react";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { takeRedirect } from "@/components/auth/flow";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/auth/callback")({
  head: () => ({ meta: [{ title: "Signing you in — TaskFlow" }] }),
  component: AuthCallbackPage,
});

/** Landing page for Google sign-in, email confirmation and magic links. */
function AuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const providerError = params.get("error") ?? hashParams.get("error");
    const description = params.get("error_description") ?? hashParams.get("error_description");
    const code = params.get("code");

    const handleCallback = async () => {
      if (providerError) {
        setError(
          description ||
            (providerError === "access_denied"
              ? "Sign-in was cancelled."
              : "Unable to complete sign-in."),
        );
        return;
      }
      if (!supabase) {
        setError("TaskFlow is not connected to Supabase yet.");
        return;
      }

      // getSession waits for the client to read any tokens in the URL.
      let { data, error: sessionError } = await supabase.auth.getSession();
      if (!data.session && code) {
        const exchange = await supabase.auth.exchangeCodeForSession(code);
        data = { session: exchange.data.session } as typeof data;
        sessionError = exchange.error;
      }
      if (!active) return;

      if (!data.session) {
        setError(
          sessionError?.message ??
            "This link has expired or was already used. Try signing in with your password.",
        );
        return;
      }
      router.history.replace(takeRedirect() ?? "/dashboard");
    };

    void handleCallback();

    return () => {
      active = false;
    };
  }, [router]);

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-8 text-center shadow-sm space-y-4">
        {error ? (
          <div role="alert" className="space-y-4">
            <div className="mx-auto grid size-12 place-items-center rounded-full bg-danger-soft text-danger">
              <AlertCircle className="size-6" />
            </div>
            <h1 className="text-lg font-semibold">Sign-in could not be completed</h1>
            <p className="text-sm text-muted-foreground">{error}</p>
            <Button asChild className="w-full">
              <Link to="/login">Back to sign in</Link>
            </Button>
          </div>
        ) : (
          <>
            <Loader2 className="mx-auto size-7 animate-spin text-brand" />
            <h1 className="text-base font-semibold">Signing you in…</h1>
            <p className="text-xs text-muted-foreground">Setting up your TaskFlow workspace.</p>
          </>
        )}
      </div>
    </main>
  );
}

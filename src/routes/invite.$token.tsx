import { useEffect, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertCircle, CheckCircle2, Loader2, LogIn, MailCheck, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/supabase";

export const Route = createFileRoute("/invite/$token")({
  component: InviteAcceptPage,
});

type InviteState = "checking" | "signed_out" | "accepting" | "accepted" | "error";

function InviteAcceptPage() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const [state, setState] = useState<InviteState>("checking");
  const [errorMsg, setErrorMsg] = useState("");
  const [acceptedRole, setAcceptedRole] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const run = async () => {
      if (!supabase) {
        if (!active) return;
        setErrorMsg("TaskFlow is not connected to Supabase yet.");
        setState("error");
        return;
      }

      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (!active) return;

      if (sessionError) {
        setErrorMsg(sessionError.message);
        setState("error");
        return;
      }

      if (!sessionData.session) {
        setState("signed_out");
        return;
      }

      setState("accepting");
      const { data, error: rpcError } = await supabase.rpc("accept_workspace_invitation", {
        p_token: token,
      });
      if (!active) return;

      if (rpcError) {
        setErrorMsg(rpcError.message);
        setState("error");
        return;
      }

      if (data && typeof data === "object" && "role" in data) {
        const roleValue = (data as { role?: unknown }).role;
        if (typeof roleValue === "string") setAcceptedRole(roleValue);
      }

      setState("accepted");
      setTimeout(() => {
        void navigate({ to: "/dashboard", replace: true });
      }, 900);
    };

    void run();

    return () => {
      active = false;
    };
  }, [token, navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md space-y-5">
        <div className="flex justify-center">
          <Link to="/login" className="flex items-center gap-2.5">
            <div className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-stone-950 font-black text-lg shadow-sm">
              T
            </div>
            <span className="text-lg font-bold tracking-tight">TaskFlow</span>
          </Link>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-sm text-center space-y-4">
          {(state === "checking" || state === "accepting") && (
            <>
              <Loader2 className="mx-auto size-8 animate-spin text-brand" />
              <div className="space-y-1">
                <h1 className="text-lg font-semibold tracking-tight">
                  {state === "checking" ? "Checking invitation…" : "Accepting invitation…"}
                </h1>
                <p className="text-sm text-muted-foreground">
                  Please wait while we verify your workspace invite.
                </p>
              </div>
            </>
          )}

          {state === "signed_out" && (
            <>
              <div className="mx-auto grid size-12 place-items-center rounded-full bg-brand-soft text-brand">
                <MailCheck className="size-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-xl font-bold tracking-tight">You&apos;re invited!</h1>
                <p className="text-sm text-muted-foreground">
                  Sign in or create an account using the email address this invitation was sent to
                  so you can join the workspace.
                </p>
              </div>
              <div className="flex flex-col gap-2.5 pt-2 sm:flex-row">
                <Button asChild className="flex-1 gap-2">
                  <Link to="/login">
                    <LogIn className="size-4" />
                    Sign in
                  </Link>
                </Button>
                <Button asChild variant="outline" className="flex-1 gap-2">
                  <Link to="/register">
                    <UserPlus className="size-4" />
                    Create account
                  </Link>
                </Button>
              </div>
            </>
          )}

          {state === "accepted" && (
            <>
              <div className="mx-auto grid size-12 place-items-center rounded-full bg-success-soft text-success">
                <CheckCircle2 className="size-6" />
              </div>
              <div className="space-y-1">
                <h1 className="text-lg font-semibold tracking-tight text-success">
                  Invitation accepted
                </h1>
                <p className="text-sm text-muted-foreground">
                  {acceptedRole
                    ? `You joined the workspace as ${acceptedRole}. Redirecting to your dashboard…`
                    : "Redirecting to your dashboard…"}
                </p>
              </div>
            </>
          )}

          {state === "error" && (
            <>
              <div className="mx-auto grid size-12 place-items-center rounded-full bg-danger-soft text-danger">
                <AlertCircle className="size-6" />
              </div>
              <div className="space-y-1.5">
                <h1 className="text-lg font-semibold tracking-tight">
                  Could not accept invitation
                </h1>
                <p className="text-sm text-muted-foreground">{errorMsg}</p>
              </div>
              <div className="flex flex-col gap-2 pt-2 sm:flex-row">
                <Button asChild className="flex-1">
                  <Link to="/login">Sign in</Link>
                </Button>
                <Button asChild variant="outline" className="flex-1">
                  <Link to="/dashboard">Go to dashboard</Link>
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

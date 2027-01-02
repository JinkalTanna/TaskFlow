import { useEffect, useRef, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { AlertCircle, CheckCircle2, Loader2, LogIn, MailCheck, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signOutWithApi } from "@/lib/api";
import { useApp } from "@/lib/store";

export const Route = createFileRoute("/invite/$token")({
  head: () => ({ meta: [{ title: "Workspace invitation — TaskFlow" }] }),
  component: InviteAcceptPage,
});

type InviteState = "checking" | "signed_out" | "accepting" | "accepted" | "error";

function InviteAcceptPage() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const { authStatus, currentUser, acceptInvitation } = useApp();
  const [state, setState] = useState<InviteState>("checking");
  const [errorMsg, setErrorMsg] = useState("");
  const [acceptedRole, setAcceptedRole] = useState<string | null>(null);
  const attempted = useRef("");
  const redirect = `/invite/${token}`;

  useEffect(() => {
    if (authStatus === "loading") return;
    if (authStatus === "signed_out") {
      attempted.current = "";
      setState("signed_out");
      return;
    }
    // Accept only once, even if the effect runs again.
    if (attempted.current === token) return;
    attempted.current = token;
    setState("accepting");
    acceptInvitation(token).then(
      ({ role }) => {
        setAcceptedRole(role);
        setState("accepted");
        window.setTimeout(() => void navigate({ to: "/dashboard", replace: true }), 900);
      },
      (error: unknown) => {
        setErrorMsg(error instanceof Error ? error.message : "Unable to accept this invitation.");
        setState("error");
      },
    );
  }, [authStatus, token, acceptInvitation, navigate]);

  const switchAccount = async () => {
    await signOutWithApi();
    void navigate({ to: "/login", search: { redirect } });
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-md space-y-5">
        <div className="flex justify-center">
          <Link to="/dashboard" className="flex items-center gap-2.5">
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
                  <Link to="/login" search={{ redirect }}>
                    <LogIn className="size-4" />
                    Sign in
                  </Link>
                </Button>
                <Button asChild variant="outline" className="flex-1 gap-2">
                  <Link to="/register" search={{ redirect }}>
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
                <p role="alert" className="text-sm text-muted-foreground">
                  {errorMsg}
                </p>
                {currentUser.email && (
                  <p className="text-xs text-muted-foreground">Signed in as {currentUser.email}</p>
                )}
              </div>
              <div className="flex flex-col gap-2 pt-2 sm:flex-row">
                <Button className="flex-1" onClick={() => void switchAccount()}>
                  Use another account
                </Button>
                <Button asChild variant="outline" className="flex-1">
                  <Link to="/dashboard">Go to dashboard</Link>
                </Button>
              </div>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

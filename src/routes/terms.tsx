import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, FileText, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/terms")({
  head: () => ({ meta: [{ title: "Terms of Service — TaskFlow" }] }),
  component: TermsPage,
});

const sections = [
  {
    title: "1. Acceptance of Terms",
    body: "By creating an account or using TaskFlow, you agree to be bound by these Terms of Service. If you are using TaskFlow on behalf of an organization or workspace, you confirm that you have authority to accept these terms on its behalf.",
  },
  {
    title: "2. Accounts and Workspace Access",
    body: "You are responsible for maintaining the confidentiality of your sign-in credentials and for all activity performed under your account. Workspace owners and administrators control invitations, member roles, and access to workspace data.",
  },
  {
    title: "3. Acceptable Use",
    body: "You agree to use TaskFlow only for lawful team collaboration and project management purposes. You may not attempt to disrupt service availability, probe or bypass security controls, upload malicious code, or use the platform to send unsolicited spam.",
  },
  {
    title: "4. Your Content",
    body: "You retain full ownership of the projects, tasks, comments, milestones, and files you add to TaskFlow. You grant TaskFlow a limited license solely to store, process, display, and deliver that content to authorized members of your workspace as needed to operate the service.",
  },
  {
    title: "5. Notifications and Third-Party Services",
    body: "TaskFlow may send transactional emails such as sign-in codes, workspace invitations, and deadline reminders when enabled in your preferences. You can manage optional notification settings at any time from your account settings.",
  },
  {
    title: "6. Availability and Changes",
    body: "We strive to keep TaskFlow reliable and responsive, though features may evolve over time. We may update these terms as the product grows and will reflect the latest effective date on this page.",
  },
  {
    title: "7. Termination",
    body: "You may stop using TaskFlow at any time. We reserve the right to suspend or terminate access to accounts that violate these terms or pose a security risk to other users.",
  },
];

function TermsPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-10 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link to="/login" className="flex items-center gap-2.5">
            <div className="grid size-8 place-items-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 text-stone-950 font-black text-base shadow-sm">
              T
            </div>
            <span className="text-base font-bold tracking-tight">TaskFlow</span>
          </Link>

          <div className="flex items-center gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to="/login" className="gap-1.5">
                <ArrowLeft className="size-3.5" />
                Back to sign in
              </Link>
            </Button>
            <Button asChild size="sm">
              <Link to="/register">Create account</Link>
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-12">
        <div className="mb-8 space-y-3 rounded-2xl border border-amber-500/20 bg-gradient-to-br from-amber-500/10 via-card to-card p-6 sm:p-8">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/25 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">
            <FileText className="size-3.5" />
            Legal
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Terms of Service</h1>
          <p className="max-w-2xl text-sm text-muted-foreground leading-relaxed">
            These terms outline the rules and expectations for using TaskFlow to manage projects,
            tasks, and team collaboration. Last updated December 2026.
          </p>
        </div>

        <div className="space-y-4">
          {sections.map((section) => (
            <section
              key={section.title}
              className="rounded-xl border border-border bg-card p-5 sm:p-6 shadow-xs"
            >
              <h2 className="text-base font-semibold tracking-tight text-foreground">
                {section.title}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{section.body}</p>
            </section>
          ))}
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-xl border border-border bg-card p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <div className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand">
              <ShieldCheck className="size-4" />
            </div>
            <div>
              <p className="text-sm font-medium">Looking for how we handle your data?</p>
              <p className="text-xs text-muted-foreground">
                Review our Privacy Policy for details on authentication, emails, and storage.
              </p>
            </div>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/privacy">Read Privacy Policy</Link>
          </Button>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-4 text-xs text-muted-foreground">
          <Link to="/login" className="font-medium text-brand hover:underline">
            Back to sign in
          </Link>
          <span>•</span>
          <Link to="/register" className="font-medium text-brand hover:underline">
            Create account
          </Link>
          <span>•</span>
          <Link to="/privacy" className="hover:text-foreground hover:underline">
            Privacy Policy
          </Link>
        </div>
      </main>
    </div>
  );
}

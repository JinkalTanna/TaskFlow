import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowLeft, Database, FileText, Lock, Mail, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [{ title: "Privacy Policy — TaskFlow" }] }),
  component: PrivacyPage,
});

const highlights = [
  {
    icon: Lock,
    title: "Authentication via Supabase",
    body: "Sign-in sessions, password resets, one-time verification codes (OTP), and Google OAuth are handled securely through Supabase Auth. We never expose privileged service keys in the browser.",
  },
  {
    icon: Mail,
    title: "Email Notifications",
    body: "Transactional emails—such as account confirmation, login codes, workspace invitations, and optional deadline reminders—are sent only to deliver features you request or enable in Settings.",
  },
  {
    icon: Database,
    title: "Data Handling & Access",
    body: "Projects, tasks, milestones, comments, and files are stored in your workspace database with row-level security policies so only authorized workspace members can view or modify them.",
  },
];

const sections = [
  {
    title: "1. Information We Collect",
    body: "When you create an account, we store your name, email address, and profile preferences. As you use TaskFlow, we also store the workspace content you create, such as projects, tasks, subtasks, comments, activity records, and uploaded file metadata.",
  },
  {
    title: "2. How We Use Your Information",
    body: "We use your information strictly to operate TaskFlow: authenticating your sessions, synchronizing workspace data in real time, sending requested notifications and invitations, and maintaining workspace security.",
  },
  {
    title: "3. Supabase Authentication & Security",
    body: "TaskFlow relies on Supabase Auth for identity management, including email/password sign-in, OTP verification, and optional Google OAuth. Session tokens are managed securely in your browser and enforced on database queries using Row Level Security (RLS).",
  },
  {
    title: "4. Email Notifications & Preferences",
    body: "Essential account emails (such as signup verification, password recovery, and workspace invites) are required for account access. Optional reminders and workspace digest emails can be toggled in Settings → Notifications.",
  },
  {
    title: "5. Data Retention and Sharing",
    body: "We do not sell your personal information or workspace data. Data is shared only with members of your workspace based on role permissions and with infrastructure providers required to host, authenticate, and deliver the service.",
  },
  {
    title: "6. Your Choices",
    body: "You can update your profile details, adjust notification preferences, and sign out from any device at any time. Workspace administrators can revoke pending invitations and manage member access from the Team page.",
  },
];

function PrivacyPage() {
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
            <ShieldCheck className="size-3.5" />
            Privacy
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Privacy Policy</h1>
          <p className="max-w-2xl text-sm text-muted-foreground leading-relaxed">
            How TaskFlow collects, secures, and handles your account and workspace data, including
            Supabase authentication and email notifications. Last updated December 2026.
          </p>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          {highlights.map((item) => (
            <div key={item.title} className="rounded-xl border border-border bg-card p-5 shadow-xs">
              <div className="mb-3 grid size-9 place-items-center rounded-lg bg-brand-soft text-brand">
                <item.icon className="size-4" />
              </div>
              <h2 className="text-sm font-semibold tracking-tight">{item.title}</h2>
              <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{item.body}</p>
            </div>
          ))}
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
              <FileText className="size-4" />
            </div>
            <div>
              <p className="text-sm font-medium">Review our Terms of Service</p>
              <p className="text-xs text-muted-foreground">
                Learn more about workspace ownership, acceptable use, and service terms.
              </p>
            </div>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link to="/terms">Read Terms of Service</Link>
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
          <Link to="/terms" className="hover:text-foreground hover:underline">
            Terms of Service
          </Link>
        </div>
      </main>
    </div>
  );
}

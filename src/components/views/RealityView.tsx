import { useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CircleDollarSign,
  GitPullRequest,
  Lightbulb,
  Plus,
  ShieldAlert,
  Target,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useApp } from "@/lib/store";

const isPast = (date: string | null) => Boolean(date && new Date(`${date}T23:59:59`) < new Date());

export function RealityView() {
  const {
    tasks,
    projects,
    commitments,
    assumptions,
    decisions,
    currentUser,
    addCommitment,
    addAssumption,
    addDecision,
  } = useApp();
  const [mode, setMode] = useState<"commitment" | "assumption" | "decision" | null>(null);
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [dueDate, setDueDate] = useState("");

  const reality = useMemo(() => {
    const openTasks = tasks.filter((task) => task.status !== "completed");
    const overdue = openTasks.filter((task) => isPast(task.dueDate));
    const urgent = openTasks.filter((task) => task.priority === "urgent");
    const silent = openTasks.filter((task) => {
      const updated = new Date(task.updatedAt).getTime();
      return Date.now() - updated > 7 * 24 * 60 * 60 * 1000;
    });
    const atRiskCommitments = commitments.filter(
      (item) => item.status !== "met" && (item.confidence < 60 || isPast(item.dueDate)),
    );
    const invalidated = assumptions.filter((item) => item.status === "invalidated");
    const riskPoints =
      overdue.length * 18 +
      urgent.length * 8 +
      silent.length * 6 +
      atRiskCommitments.length * 14 +
      invalidated.length * 12;
    return {
      overdue,
      urgent,
      silent,
      atRiskCommitments,
      invalidated,
      confidence: Math.max(0, Math.min(100, 100 - riskPoints)),
    };
  }, [assumptions, commitments, tasks]);

  const save = () => {
    if (!title.trim()) return;
    if (mode === "commitment")
      addCommitment({
        projectId: null,
        title: title.trim(),
        ownerId: currentUser.id || null,
        dueDate: dueDate || null,
        status: "open",
        confidence: 70,
        evidence: detail.trim(),
      });
    if (mode === "assumption")
      addAssumption({
        projectId: null,
        statement: title.trim(),
        ownerId: currentUser.id || null,
        reviewDate: dueDate || null,
        status: "active",
        impact: "medium",
      });
    if (mode === "decision")
      addDecision({
        projectId: null,
        title: title.trim(),
        rationale: detail.trim(),
        ownerId: currentUser.id || null,
        reviewDate: dueDate || null,
      });
    setTitle("");
    setDetail("");
    setDueDate("");
    setMode(null);
  };

  const projectName = (id: string | null) =>
    projects.find((project) => project.id === id)?.name ?? "Workspace";
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-gradient-to-r from-primary/10 via-brand/10 to-card p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-brand">
              <ShieldAlert className="size-4" /> Project Reality Engine
            </div>
            <h1 className="mt-2 text-3xl font-bold tracking-tight">Is the plan actually real?</h1>
            <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
              TaskFlow calculates this view from your saved tasks, commitments, assumptions, and
              decisions. It does not invent progress.
            </p>
          </div>
          <div className="rounded-xl border border-border bg-card px-5 py-3 text-center shadow-sm">
            <div className="text-3xl font-bold">{reality.confidence}%</div>
            <div className="text-xs text-muted-foreground">delivery confidence</div>
          </div>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <AlertTriangle className="size-4 text-destructive" /> Active risks
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">
              {reality.overdue.length + reality.urgent.length + reality.atRiskCommitments.length}
            </div>
            <p className="text-xs text-muted-foreground">
              overdue work, urgent work, or uncertain commitments
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <GitPullRequest className="size-4 text-amber-500" /> Silent blockers
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{reality.silent.length}</div>
            <p className="text-xs text-muted-foreground">open tasks with no update in 7 days</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center gap-2">
              <Target className="size-4 text-primary" /> Decisions recorded
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{decisions.length}</div>
            <p className="text-xs text-muted-foreground">decision memory for the workspace</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>What needs attention</CardTitle>
            <CardDescription>
              These are direct signals from task and commitment records.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {[
              ...reality.overdue.map((task) => ({
                label: task.title,
                reason: `Overdue${task.dueDate ? ` since ${task.dueDate}` : ""}`,
              })),
              ...reality.atRiskCommitments.map((item) => ({
                label: item.title,
                reason: `Commitment confidence ${item.confidence}%`,
              })),
              ...reality.silent.map((task) => ({
                label: task.title,
                reason: "No update recorded in 7 days",
              })),
            ]
              .slice(0, 8)
              .map((item, index) => (
                <div
                  key={`${item.label}-${index}`}
                  className="flex items-start gap-3 rounded-lg border border-border p-3"
                >
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />
                  <div>
                    <p className="text-sm font-medium">{item.label}</p>
                    <p className="text-xs text-muted-foreground">{item.reason}</p>
                  </div>
                </div>
              ))}
            {reality.overdue.length + reality.atRiskCommitments.length + reality.silent.length ===
              0 && (
              <div className="flex gap-2 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="size-4" />
                No evidence-based risks are currently detected.
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Commitments</CardTitle>
            <CardDescription>
              Promises with an owner, date, confidence, and supporting evidence.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {commitments.slice(0, 5).map((item) => (
              <div key={item.id} className="rounded-lg border border-border p-3">
                <div className="flex justify-between gap-3">
                  <p className="text-sm font-medium">{item.title}</p>
                  <span className="text-xs font-semibold">{item.confidence}%</span>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {projectName(item.projectId)} · {item.dueDate ?? "No due date"}
                  {item.evidence ? ` · ${item.evidence}` : ""}
                </p>
              </div>
            ))}
            {!commitments.length && (
              <p className="text-sm text-muted-foreground">No commitments recorded yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex gap-2">
              <Lightbulb className="size-5 text-brand" /> Assumption tracker
            </CardTitle>
            <CardDescription>
              Make hidden project assumptions visible before they become delays.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {assumptions.slice(0, 5).map((item) => (
              <div key={item.id} className="rounded-lg border border-border p-3">
                <p className="text-sm font-medium">{item.statement}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {item.status} · {item.impact} impact · review {item.reviewDate ?? "not scheduled"}
                </p>
              </div>
            ))}
            {!assumptions.length && (
              <p className="text-sm text-muted-foreground">No assumptions recorded yet.</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex gap-2">
              <CircleDollarSign className="size-5 text-brand" /> Decision memory
            </CardTitle>
            <CardDescription>Record why a decision was made, not just the result.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {decisions.slice(0, 5).map((item) => (
              <div key={item.id} className="rounded-lg border border-border p-3">
                <p className="text-sm font-medium">{item.title}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {item.rationale || "No rationale recorded"}
                </p>
              </div>
            ))}
            {!decisions.length && (
              <p className="text-sm text-muted-foreground">No decisions recorded yet.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Record project intelligence</CardTitle>
          <CardDescription>
            These records become part of the real workspace data and are used in future briefings.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setMode("commitment")}>
              <Plus className="mr-1 size-4" /> Commitment
            </Button>
            <Button variant="outline" onClick={() => setMode("assumption")}>
              <Plus className="mr-1 size-4" /> Assumption
            </Button>
            <Button variant="outline" onClick={() => setMode("decision")}>
              <Plus className="mr-1 size-4" /> Decision
            </Button>
          </div>
          {mode && (
            <div className="mt-4 grid gap-3 rounded-lg border border-border p-4">
              <Input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={
                  mode === "assumption"
                    ? "Example: Client will approve content by Friday"
                    : `Describe the ${mode}`
                }
              />
              <Textarea
                value={detail}
                onChange={(event) => setDetail(event.target.value)}
                placeholder={
                  mode === "decision"
                    ? "Why was this decision made?"
                    : "Evidence or context (optional)"
                }
              />
              <Input
                type="date"
                value={dueDate}
                onChange={(event) => setDueDate(event.target.value)}
              />
              <div className="flex gap-2">
                <Button onClick={save}>Save {mode}</Button>
                <Button variant="ghost" onClick={() => setMode(null)}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

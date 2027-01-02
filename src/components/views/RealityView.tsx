import { useMemo, useState, type ReactNode } from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useApp } from "@/lib/store";
import { formatDate, isRiskyCommitment, toDateKey } from "@/lib/format";
import type { Assumption, Commitment, Task } from "@/data/types";
import { toast } from "sonner";

/** Due today is not past. */
const isPast = (date: string | null) => Boolean(date && date < toDateKey());

const WEEK = 7 * 24 * 60 * 60 * 1000;

const commitmentStatuses: Record<Commitment["status"], string> = {
  open: "Open",
  at_risk: "At risk",
  met: "Met",
  missed: "Missed",
};

const assumptionStatuses: Record<Assumption["status"], string> = {
  active: "Active",
  validated: "Validated",
  invalidated: "Invalidated",
};

/** Shows the first five items, with a toggle for the rest. */
function ExpandableList<T>({
  items,
  empty,
  render,
}: {
  items: T[];
  empty: ReactNode;
  render: (item: T) => ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  if (!items.length) return <>{empty}</>;
  return (
    <>
      {(expanded ? items : items.slice(0, 5)).map(render)}
      {items.length > 5 && (
        <Button variant="ghost" size="sm" className="w-full" onClick={() => setExpanded(!expanded)}>
          {expanded ? "Show fewer" : `Show all (${items.length})`}
        </Button>
      )}
    </>
  );
}

function StatusSelect<T extends string>({
  value,
  options,
  label,
  onChange,
}: {
  value: T;
  options: Record<T, string>;
  label: string;
  onChange: (value: T) => void;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as T)}>
      <SelectTrigger className="h-8 w-32 text-xs" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(options).map(([key, text]) => (
          <SelectItem key={key} value={key}>
            {text as string}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

const emptyText = (text: string) => <p className="text-sm text-muted-foreground">{text}</p>;

export function RealityView() {
  const {
    tasks,
    projects,
    commitments,
    assumptions,
    decisions,
    currentUser,
    canEdit,
    openTask,
    addCommitment,
    addAssumption,
    addDecision,
    updateCommitment,
    updateAssumption,
  } = useApp();
  const [mode, setMode] = useState<"commitment" | "assumption" | "decision" | null>(null);
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [saving, setSaving] = useState(false);

  const reality = useMemo(() => {
    let overdue = 0;
    let urgentOnly = 0;
    let silent = 0;
    const flagged: { task: Task; reasons: string[]; severity: number }[] = [];
    for (const task of tasks) {
      if (task.status === "completed") continue;
      const reasons: string[] = [];
      let severity = 0;
      if (isPast(task.dueDate)) {
        overdue += 1;
        severity = 3;
        reasons.push(`Overdue since ${formatDate(task.dueDate)}`);
      }
      if (task.priority === "urgent") {
        // An urgent task that is also overdue is one risk, not two.
        if (!severity) {
          urgentOnly += 1;
          severity = 2;
        }
        reasons.push("Urgent");
      }
      if (Date.now() - new Date(task.updatedAt).getTime() > WEEK) {
        silent += 1;
        severity = severity || 1;
        reasons.push("No update in 7 days");
      }
      if (reasons.length) flagged.push({ task, reasons, severity });
    }
    flagged.sort((a, b) => b.severity - a.severity);

    const atRiskCommitments = commitments.filter(isRiskyCommitment);
    const invalidated = assumptions.filter((item) => item.status === "invalidated");
    const riskPoints =
      overdue * 18 +
      urgentOnly * 8 +
      silent * 6 +
      atRiskCommitments.length * 14 +
      invalidated.length * 12;
    const hasData = tasks.length + commitments.length + assumptions.length > 0;

    return {
      silent,
      flagged,
      atRiskCommitments,
      invalidated,
      activeRisks: overdue + urgentOnly + atRiskCommitments.length,
      confidence: hasData ? Math.max(0, 100 - riskPoints) : null,
    };
  }, [assumptions, commitments, tasks]);

  const attention = [
    ...reality.flagged.map(({ task, reasons }) => ({
      id: task.id,
      label: task.title,
      reason: reasons.join(" · "),
      taskId: task.id,
    })),
    ...reality.atRiskCommitments.map((item) => ({
      id: item.id,
      label: item.title,
      reason: `Commitment ${commitmentStatuses[item.status].toLowerCase()} at ${item.confidence}% confidence`,
      taskId: null,
    })),
    ...reality.invalidated.map((item) => ({
      id: item.id,
      label: item.statement,
      reason: "Assumption invalidated",
      taskId: null,
    })),
  ];

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!mode || !title.trim() || saving) return;
    const common = { projectId: null, ownerId: currentUser.id || null };
    setSaving(true);
    const ok = await (mode === "commitment"
      ? addCommitment({
          ...common,
          title: title.trim(),
          dueDate: dueDate || null,
          status: "open",
          confidence: 70,
          evidence: detail.trim(),
        })
      : mode === "assumption"
        ? addAssumption({
            ...common,
            statement: title.trim(),
            reviewDate: dueDate || null,
            status: "active",
            impact: "medium",
          })
        : addDecision({
            ...common,
            title: title.trim(),
            rationale: detail.trim(),
            reviewDate: dueDate || null,
          }));
    setSaving(false);
    if (!ok) return;
    toast.success(`${mode[0]?.toUpperCase()}${mode.slice(1)} saved`);
    setTitle("");
    setDetail("");
    setDueDate("");
    setMode(null);
  };

  const projectName = (id: string | null) =>
    projects.find((project) => project.id === id)?.name ?? "Workspace";

  const saveConfidence = async (item: Commitment, input: HTMLInputElement) => {
    const value = Number(input.value);
    if (input.value === "" || !Number.isFinite(value)) {
      input.value = String(item.confidence);
      return;
    }
    const confidence = Math.min(100, Math.max(0, Math.round(value)));
    input.value = String(confidence);
    if (confidence === item.confidence) return;
    if (await updateCommitment(item.id, { confidence })) toast.success("Confidence updated");
  };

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
            <div className="text-3xl font-bold">
              {reality.confidence === null ? "—" : `${reality.confidence}%`}
            </div>
            <div className="text-xs text-muted-foreground">
              {reality.confidence === null ? "not enough data yet" : "delivery confidence"}
            </div>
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
            <div className="text-3xl font-bold">{reality.activeRisks}</div>
            <p className="text-xs text-muted-foreground">
              overdue or urgent tasks, and uncertain commitments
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
            <div className="text-3xl font-bold">{reality.silent}</div>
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
              Direct signals from task, commitment, and assumption records.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <ExpandableList
              items={attention}
              empty={
                <div className="flex gap-2 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="size-4" />
                  No evidence-based risks are currently detected.
                </div>
              }
              render={(item) => {
                const body = (
                  <>
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />
                    <span>
                      <span className="block text-sm font-medium">{item.label}</span>
                      <span className="block text-xs text-muted-foreground">{item.reason}</span>
                    </span>
                  </>
                );
                const className =
                  "flex w-full items-start gap-3 rounded-lg border border-border p-3 text-left";
                return item.taskId ? (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => openTask(item.taskId)}
                    className={`${className} hover:bg-muted/40`}
                  >
                    {body}
                  </button>
                ) : (
                  <div key={item.id} className={className}>
                    {body}
                  </div>
                );
              }}
            />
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
            <ExpandableList
              items={commitments}
              empty={emptyText("No commitments recorded yet.")}
              render={(item) => (
                <div key={item.id} className="rounded-lg border border-border p-3">
                  <p className="text-sm font-medium">{item.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {projectName(item.projectId)} ·{" "}
                    {item.dueDate ? formatDate(item.dueDate) : "No due date"}
                    {item.evidence ? ` · ${item.evidence}` : ""}
                  </p>
                  {canEdit ? (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <StatusSelect
                        value={item.status}
                        options={commitmentStatuses}
                        label={`Status of ${item.title}`}
                        onChange={async (status) => {
                          if (await updateCommitment(item.id, { status })) {
                            toast.success("Commitment updated");
                          }
                        }}
                      />
                      <label className="flex items-center gap-1 text-xs text-muted-foreground">
                        Confidence
                        <Input
                          // Remounts when the saved value changes, including a rollback.
                          key={item.confidence}
                          type="number"
                          min={0}
                          max={100}
                          defaultValue={item.confidence}
                          className="h-8 w-20 text-xs"
                          onBlur={(e) => void saveConfidence(item, e.currentTarget)}
                          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                        />
                        %
                      </label>
                    </div>
                  ) : (
                    <p className="mt-1 text-xs font-semibold">
                      {commitmentStatuses[item.status]} · {item.confidence}% confidence
                    </p>
                  )}
                </div>
              )}
            />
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
            <ExpandableList
              items={assumptions}
              empty={emptyText("No assumptions recorded yet.")}
              render={(item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{item.statement}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {canEdit ? "" : `${assumptionStatuses[item.status]} · `}
                      {item.impact} impact · review{" "}
                      {item.reviewDate ? formatDate(item.reviewDate) : "not scheduled"}
                    </p>
                  </div>
                  {canEdit && (
                    <StatusSelect
                      value={item.status}
                      options={assumptionStatuses}
                      label={`Status of ${item.statement}`}
                      onChange={async (status) => {
                        if (await updateAssumption(item.id, { status })) {
                          toast.success("Assumption updated");
                        }
                      }}
                    />
                  )}
                </div>
              )}
            />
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
            <ExpandableList
              items={decisions}
              empty={emptyText("No decisions recorded yet.")}
              render={(item) => (
                <div key={item.id} className="rounded-lg border border-border p-3">
                  <p className="text-sm font-medium">{item.title}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {item.rationale || "No rationale recorded"}
                  </p>
                </div>
              )}
            />
          </CardContent>
        </Card>
      </div>

      {canEdit && (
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
              <form onSubmit={save} className="mt-4 grid gap-3 rounded-lg border border-border p-4">
                <Input
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  aria-label={`${mode} description`}
                  required
                  placeholder={
                    mode === "assumption"
                      ? "Example: Client will approve content by Friday"
                      : `Describe the ${mode}`
                  }
                />
                {mode !== "assumption" && (
                  <Textarea
                    value={detail}
                    onChange={(event) => setDetail(event.target.value)}
                    aria-label={mode === "decision" ? "Rationale" : "Evidence"}
                    placeholder={
                      mode === "decision"
                        ? "Why was this decision made?"
                        : "Evidence or context (optional)"
                    }
                  />
                )}
                <label className="grid gap-1 text-xs text-muted-foreground">
                  {mode === "commitment" ? "Due date" : "Review date"} (optional)
                  <Input
                    type="date"
                    value={dueDate}
                    onChange={(event) => setDueDate(event.target.value)}
                  />
                </label>
                <div className="flex gap-2">
                  <Button type="submit" disabled={saving}>
                    Save {mode}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setMode(null);
                      setTitle("");
                      setDetail("");
                      setDueDate("");
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

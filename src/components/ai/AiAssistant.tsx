import { useEffect, useRef, useState } from "react";
import { Bot, Send, Sparkles } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApp } from "@/lib/store";
import { isOverdue, isRiskyCommitment } from "@/lib/format";

interface Message {
  id: string;
  sender: "user" | "assistant";
  text: string;
  time: string;
}

const now = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const quickPrompts = [
  { label: "What is done?", prompt: "What all things are done in this workspace?" },
  {
    label: "Risk analysis",
    prompt: "Identify potential blockers, overdue items, and high risk tasks.",
  },
  { label: "Reality check", prompt: "Give me a project reality briefing based on the saved data." },
  { label: "Team workload", prompt: "Show team workload." },
];

export function AiAssistant() {
  const {
    aiOpen,
    setAiOpen,
    tasks,
    projects,
    users,
    currentUser,
    commitments,
    assumptions,
    decisions,
  } = useApp();
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>(() => [
    {
      id: "msg-0",
      sender: "assistant",
      text: "Hello! I summarize the tasks, commitments, assumptions, and decisions saved in this workspace. I match keywords, so try “what is done?”, “what is at risk?” or “team workload”.",
      time: now(),
    },
  ]);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const buildResponse = (text: string): string => {
    const activeProjects = projects.filter((p) => p.status === "active");
    const completed = tasks.filter((t) => t.status === "completed");
    const inProgress = tasks.filter((t) => t.status === "in_progress").length;
    const urgentTasks = tasks.filter((t) => t.priority === "urgent" && t.status !== "completed");
    const overdueTasks = tasks.filter((t) => isOverdue(t.dueDate, t.status));
    const staleTasks = tasks.filter(
      (t) =>
        t.status !== "completed" && Date.now() - new Date(t.updatedAt).getTime() > 7 * 86400000,
    );
    const atRiskCommitments = commitments.filter(isRiskyCommitment);

    const lower = text.toLowerCase();
    const requestedProject = projects.find((p) => lower.includes(p.name.toLowerCase()));

    if (requestedProject && (lower.includes("brief") || lower.includes("project"))) {
      const projectTasks = tasks.filter((t) => t.projectId === requestedProject.id);
      const done = projectTasks.filter((t) => t.status === "completed");
      const open = projectTasks.filter((t) => t.status !== "completed");
      return `Project briefing: ${requestedProject.name}\n\n• Status: ${requestedProject.status.replace("_", " ")}\n• Health: ${requestedProject.health.replace("_", " ")}\n• Total tasks: ${projectTasks.length}\n• Completed: ${done.length}\n• Open: ${open.length}\n• Open task list: ${open.map((t) => t.title).join(", ") || "None"}\n• Completed task list: ${done.map((t) => t.title).join(", ") || "None"}`;
    }

    // Checked before the generic "task" and "status" matches below.
    if (lower.includes("team") || lower.includes("workload")) {
      const breakdown = users
        .map((u) => {
          const open = tasks.filter((t) => t.assigneeId === u.id && t.status !== "completed");
          const late = open.filter((t) => isOverdue(t.dueDate, t.status)).length;
          return `• ${u.name} (${u.role}): ${open.length} open${late ? `, ${late} overdue` : ""}`;
        })
        .join("\n");
      const unassigned = tasks.filter((t) => !t.assigneeId && t.status !== "completed").length;
      return `Team workload\n\n${breakdown || "No team members are recorded yet."}\n• Unassigned open tasks: ${unassigned}`;
    }

    if (lower.includes("what all") || lower.includes("done") || lower.includes("completed")) {
      const names = completed
        .slice(0, 8)
        .map(
          (t) =>
            `• ${t.title} (${projects.find((p) => p.id === t.projectId)?.name ?? "Unknown project"})`,
        )
        .join("\n");
      return `Completed work\n\n• Completed tasks: ${completed.length} of ${tasks.length}\n${names || "• No completed tasks have been recorded yet."}`;
    }

    if (
      lower.includes("sprint") ||
      lower.includes("status") ||
      lower.includes("briefing") ||
      lower.includes("reality")
    ) {
      const signal = overdueTasks[0]
        ? `Most immediate signal: ${overdueTasks[0].title} is overdue.`
        : atRiskCommitments[0]
          ? `Most immediate signal: commitment “${atRiskCommitments[0].title}” has ${atRiskCommitments[0].confidence}% confidence.`
          : "No overdue task or low-confidence commitment is currently recorded.";
      return `Workspace briefing\n\n• Active projects: ${activeProjects.length}${activeProjects.length ? ` (${activeProjects.map((p) => p.name).join(", ")})` : ""}\n• Completed tasks: ${completed.length} of ${tasks.length} (${Math.round((completed.length / Math.max(tasks.length, 1)) * 100)}%)\n• In progress: ${inProgress}\n• Urgent open tasks: ${urgentTasks.length}\n• Overdue tasks: ${overdueTasks.length}\n• Uncertain commitments: ${atRiskCommitments.length}\n• Open tasks not updated in 7 days: ${staleTasks.length}\n• Active assumptions: ${assumptions.filter((a) => a.status === "active").length}\n• Recorded decisions: ${decisions.length}\n\n${signal}`;
    }

    if (lower.includes("risk") || lower.includes("blocker") || lower.includes("overdue")) {
      const list =
        overdueTasks
          .slice(0, 3)
          .map((t) => `  • ${t.key}: ${t.title} (Due: ${t.dueDate})`)
          .join("\n") || "  • No overdue items.";
      return `Risk assessment\n\n• Overdue tasks: ${overdueTasks.length}\n${list}\n• Urgent open tasks: ${urgentTasks.length}\n• Low-confidence or overdue commitments: ${atRiskCommitments.length}\n• Open tasks not updated in 7 days: ${staleTasks.length}`;
    }

    if (lower.includes("breakdown") || lower.includes("task") || lower.includes("milestone")) {
      return `Task summary\n\n• Total tasks: ${tasks.length}\n• Completed: ${completed.length}\n• In progress: ${inProgress}\n• Not started: ${tasks.filter((t) => t.status === "todo" || t.status === "backlog").length}`;
    }

    return `Workspace summary\n\n• Saved tasks: ${tasks.length}\n• Projects: ${projects.length}\n• Commitments: ${commitments.length}\n• Assumptions: ${assumptions.length}\n• Decisions: ${decisions.length}\n\nTry “what is done?”, “what is at risk?”, “team workload” or “give me a briefing”.`;
  };

  const handleSend = (textToSend?: string) => {
    const text = (textToSend ?? input).trim();
    if (!text) return;
    const id = crypto.randomUUID();
    setMessages((prev) => [
      ...prev,
      { id: `u-${id}`, sender: "user", text, time: now() },
      { id: `a-${id}`, sender: "assistant", text: buildResponse(text), time: now() },
    ]);
    if (!textToSend) setInput("");
  };

  return (
    <Sheet open={aiOpen} onOpenChange={setAiOpen}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-lg p-0 flex flex-col gap-0 border-l border-border bg-background"
      >
        {/* Header */}
        <div className="flex items-center gap-2.5 border-b border-border bg-sidebar py-3.5 pl-5 pr-12">
          <div className="grid size-8 place-items-center rounded-lg bg-brand text-brand-foreground shadow-sm">
            <Sparkles className="size-4" aria-hidden />
          </div>
          <div>
            <SheetTitle className="text-sm font-semibold">Workspace Assistant</SheetTitle>
            <SheetDescription className="text-[11px] text-muted-foreground">
              Answers from the records saved in this workspace
            </SheetDescription>
          </div>
        </div>

        {/* Quick Suggestion Prompts */}
        <div className="border-b border-border/60 bg-muted/20 px-4 py-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scroll-thin">
            {quickPrompts.map((qp) => (
              <button
                key={qp.label}
                type="button"
                onClick={() => handleSend(qp.prompt)}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent transition-colors"
              >
                {qp.label}
              </button>
            ))}
          </div>
        </div>

        {/* Message Thread */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4" aria-live="polite">
          {messages.map((m) => (
            <div
              key={m.id}
              className={`flex gap-3 text-xs leading-relaxed ${
                m.sender === "user" ? "flex-row-reverse" : "flex-row"
              }`}
            >
              <div
                className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                  m.sender === "user"
                    ? "bg-brand text-brand-foreground"
                    : "bg-primary/10 text-primary border border-primary/20"
                }`}
              >
                {m.sender === "user" ? (
                  currentUser.initials
                ) : (
                  <Bot className="size-4" aria-hidden />
                )}
              </div>

              <div
                className={`max-w-[85%] rounded-xl p-3.5 space-y-2 ${
                  m.sender === "user"
                    ? "bg-brand text-brand-foreground"
                    : "bg-card border border-border text-foreground shadow-xs"
                }`}
              >
                <div className="whitespace-pre-wrap break-words leading-relaxed">{m.text}</div>
                <div
                  className={`text-[10px] text-right ${
                    m.sender === "user" ? "text-brand-foreground" : "text-muted-foreground"
                  }`}
                >
                  {m.time}
                </div>
              </div>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>

        {/* Input area */}
        <div className="border-t border-border p-3 bg-background">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-2"
          >
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about tasks, risks, workload…"
              aria-label="Ask the workspace assistant"
              className="text-xs h-9"
            />
            <Button
              type="submit"
              size="icon"
              className="size-9 shrink-0"
              disabled={!input.trim()}
              aria-label="Send"
            >
              <Send className="size-4" aria-hidden />
            </Button>
          </form>
        </div>
      </SheetContent>
    </Sheet>
  );
}

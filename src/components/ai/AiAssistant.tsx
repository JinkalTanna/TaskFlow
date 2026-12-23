import { useRef, useState } from "react";
import { Bot, Send, Sparkles, Wand2, Zap, Loader2 } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useApp } from "@/lib/store";
import { toast } from "sonner";

interface Message {
  id: string;
  sender: "user" | "ai";
  text: string;
  time: string;
  actionableTasks?:
    | { title: string; priority: "high" | "medium" | "low"; projectId?: string | undefined }[]
    | undefined;
}

export function AiAssistant() {
  const {
    aiOpen,
    setAiOpen,
    tasks,
    projects,
    users,
    currentUser,
    createTask,
    commitments,
    assumptions,
    decisions,
  } = useApp();
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "msg-0",
      sender: "ai",
      text: "Hello! I brief only from the tasks, commitments, assumptions, and decisions saved in this workspace. Ask “what is done?” or “what is at risk?” for an evidence-based briefing.",
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);
  const bottomRef = useRef<HTMLDivElement>(null);

  const quickPrompts = [
    {
      label: "📊 What is done?",
      prompt: "What all things are done in this workspace?",
    },
    {
      label: "⚠️ Risk Analysis",
      prompt: "Identify potential blockers, overdue items, and high risk tasks.",
    },
    {
      label: "🧠 Reality Check",
      prompt: "Give me a project reality briefing based on the saved data.",
    },
    {
      label: "👥 Team Workload",
      prompt: "Give an overview of team member workload and task distribution.",
    },
  ];

  const buildResponse = (
    text: string,
  ): {
    responseText: string;
    actionable?: { title: string; priority: "high" | "medium" | "low"; projectId?: string }[];
  } => {
    const activeProjects = projects.filter((p) => p.status === "active");
    const completed = tasks.filter((t) => t.status === "completed");
    const completedTasks = completed.length;
    const inProgressTasks = tasks.filter((t) => t.status === "in_progress").length;
    const urgentTasks = tasks.filter((t) => t.priority === "urgent" && t.status !== "completed");
    const overdueTasks = tasks.filter(
      (t) => t.dueDate && new Date(t.dueDate) < new Date() && t.status !== "completed",
    );

    const lower = text.toLowerCase();
    const staleTasks = tasks.filter(
      (t) =>
        t.status !== "completed" && Date.now() - new Date(t.updatedAt).getTime() > 7 * 86400000,
    );
    const atRiskCommitments = commitments.filter(
      (c) =>
        c.status !== "met" &&
        (c.confidence < 60 || (c.dueDate && new Date(`${c.dueDate}T23:59:59`) < new Date())),
    );
    const doneNames = completed
      .slice(0, 8)
      .map(
        (t) =>
          `• ${t.title} — ${projects.find((p) => p.id === t.projectId)?.name ?? "Unknown project"}`,
      )
      .join("\n");
    const requestedProject = projects.find((project) => lower.includes(project.name.toLowerCase()));

    if (requestedProject && (lower.includes("brief") || lower.includes("project"))) {
      const projectTasks = tasks.filter((task) => task.projectId === requestedProject.id);
      const projectDone = projectTasks.filter((task) => task.status === "completed");
      const projectOpen = projectTasks.filter((task) => task.status !== "completed");
      return {
        responseText: `Project briefing: ${requestedProject.name}\n\n• Status: ${requestedProject.status.replace("_", " ")}\n• Health: ${requestedProject.health.replace("_", " ")}\n• Total tasks: ${projectTasks.length}\n• Completed: ${projectDone.length}\n• Open: ${projectOpen.length}\n• Open task list: ${projectOpen.map((task) => task.title).join(", ") || "None"}\n• Completed task list: ${projectDone.map((task) => task.title).join(", ") || "None"}\n\nThis briefing is based only on records saved in TaskFlow.`,
      };
    }

    if (
      lower.includes("what all") ||
      lower.includes("what is done") ||
      lower.includes("completed") ||
      lower.includes("done")
    ) {
      return {
        responseText: `Completed work\n\n• Completed tasks: ${completedTasks} of ${tasks.length}\n${doneNames || "• No completed tasks have been recorded yet."}\n\nThis answer uses tasks whose saved status is completed. It does not infer work from chat messages or activity outside TaskFlow.`,
      };
    }
    if (
      lower.includes("sprint") ||
      lower.includes("status") ||
      lower.includes("briefing") ||
      lower.includes("reality")
    ) {
      return {
        responseText: `Workspace reality briefing\n\n• Active projects: ${activeProjects.length}${activeProjects.length ? ` (${activeProjects.map((p) => p.name).join(", ")})` : ""}\n• Completed tasks: ${completedTasks} of ${tasks.length} (${Math.round((completedTasks / Math.max(tasks.length, 1)) * 100)}%)\n• In progress: ${inProgressTasks}\n• Urgent open tasks: ${urgentTasks.length}\n• Overdue tasks: ${overdueTasks.length}\n• Uncertain commitments: ${atRiskCommitments.length}\n• Silent blockers: ${staleTasks.length} open tasks have not been updated in 7 days\n• Active assumptions: ${assumptions.filter((a) => a.status === "active").length}\n• Recorded decisions: ${decisions.length}\n\n${overdueTasks[0] ? `Most immediate signal: ${overdueTasks[0].title} is overdue.` : atRiskCommitments[0] ? `Most immediate signal: commitment “${atRiskCommitments[0].title}” has ${atRiskCommitments[0].confidence}% confidence.` : "No overdue task or low-confidence commitment is currently recorded."}`,
      };
    } else if (lower.includes("risk") || lower.includes("blocker") || lower.includes("overdue")) {
      return {
        responseText: `Risk assessment\n\n• Overdue tasks: ${overdueTasks.length}\n${
          overdueTasks
            .slice(0, 3)
            .map((t) => `  • ${t.key}: ${t.title} (Due: ${t.dueDate})`)
            .join("\n") || "  - No critical overdue items."
        }\n• Urgent open tasks: ${urgentTasks.length}\n• Low-confidence or overdue commitments: ${atRiskCommitments.length}\n• Tasks without an update for 7 days: ${staleTasks.length}\n\nThe risks above come from dates, status, confidence, and last-updated values stored in TaskFlow.`,
      };
    } else if (
      lower.includes("breakdown") ||
      lower.includes("task") ||
      lower.includes("milestone")
    ) {
      return {
        responseText: `Task data summary\n\n• Total tasks: ${tasks.length}\n• Completed: ${completedTasks}\n• In progress: ${inProgressTasks}\n• Not started: ${tasks.filter((t) => t.status === "todo" || t.status === "backlog").length}\n\nAdd a specific project goal if you want a human-reviewed breakdown; I will not invent implementation work.`,
      };
    } else if (lower.includes("team") || lower.includes("workload")) {
      const teamBreakdown = users
        .map((u) => {
          const userTasks = tasks.filter((t) => t.assigneeId === u.id && t.status !== "completed");
          return `• ${u.name} (${u.role}): ${userTasks.length} active tasks`;
        })
        .join("\n");
      return {
        responseText: `Team workload distribution\n\n${teamBreakdown || "No team members or assigned tasks are recorded yet."}\n\nCounts reflect open tasks assigned in TaskFlow; no claim about balance is made without capacity estimates.`,
      };
    } else {
      return {
        responseText: `Workspace summary\n\n• Saved tasks: ${tasks.length}\n• Projects: ${projects.length}\n• Commitments: ${commitments.length}\n• Assumptions: ${assumptions.length}\n• Decisions: ${decisions.length}\n\nAsk “what is done?”, “what is at risk?”, or “give me a reality briefing.”`,
      };
    }
  };

  const handleSend = (textToSend?: string) => {
    const text = (textToSend ?? input).trim();
    if (!text || thinking) return;

    const userMsg: Message = {
      id: `u-${Date.now()}`,
      sender: "user",
      text,
      time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!textToSend) setInput("");
    setThinking(true);

    // Use a short delay to show "thinking" state for UX, then respond instantly
    requestAnimationFrame(() => {
      setTimeout(() => {
        const { responseText, actionable } = buildResponse(text);
        setMessages((prev) => [
          ...prev,
          {
            id: `ai-${Date.now()}`,
            sender: "ai",
            text: responseText,
            time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            actionableTasks: actionable,
          },
        ]);
        setThinking(false);
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
      }, 300);
    });
  };

  const addAiTask = (taskItem: {
    title: string;
    priority: "high" | "medium" | "low";
    projectId?: string | undefined;
  }) => {
    createTask({
      title: taskItem.title,
      projectId: taskItem.projectId || projects[0]?.id || "",
      status: "todo",
      priority: taskItem.priority,
      assigneeId: currentUser.id,
      dueDate: null,
    });
    toast.success("Created task from AI suggestion", { description: taskItem.title });
  };

  return (
    <Sheet open={aiOpen} onOpenChange={setAiOpen}>
      <SheetContent
        side="right"
        className="w-full sm:max-w-lg p-0 flex flex-col border-l border-border bg-background"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border bg-sidebar px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="grid size-8 place-items-center rounded-lg bg-brand text-brand-foreground shadow-sm">
              <Sparkles className="size-4" />
            </div>
            <div>
              <SheetTitle className="text-sm font-semibold flex items-center gap-1.5">
                TaskFlow AI
                <span className="rounded-full bg-success-soft text-success border border-success/30 px-1.5 py-0.5 text-[10px] font-medium">
                  Ready
                </span>
              </SheetTitle>
              <p className="text-[11px] text-muted-foreground">
                Local Ollama / Embedded Intelligence
              </p>
            </div>
          </div>
        </div>

        {/* Quick Suggestion Prompts */}
        <div className="border-b border-border/60 bg-muted/20 px-4 py-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scroll-thin">
            {quickPrompts.map((qp, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleSend(qp.prompt)}
                disabled={thinking}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent transition-colors disabled:opacity-50"
              >
                {qp.label}
              </button>
            ))}
          </div>
        </div>

        {/* Message Thread */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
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
                {m.sender === "user" ? currentUser.initials : <Bot className="size-4" />}
              </div>

              <div
                className={`max-w-[85%] rounded-xl p-3.5 space-y-2 ${
                  m.sender === "user"
                    ? "bg-brand text-brand-foreground"
                    : "bg-card border border-border text-foreground shadow-xs"
                }`}
              >
                <div className="whitespace-pre-wrap leading-relaxed">{m.text}</div>

                {m.actionableTasks && m.actionableTasks.length > 0 && (
                  <div className="mt-3 space-y-1.5 border-t border-border/80 pt-2.5">
                    <span className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1">
                      <Wand2 className="size-3" /> Quick Add Suggestions:
                    </span>
                    {m.actionableTasks.map((act, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2 rounded-md bg-muted/50 p-2 text-[11px]"
                      >
                        <span className="truncate">{act.title}</span>
                        <Button
                          size="sm"
                          variant="secondary"
                          className="h-6 px-2 text-[10px] gap-1 shrink-0"
                          onClick={() => addAiTask(act)}
                        >
                          <Zap className="size-2.5 text-brand" /> Add Task
                        </Button>
                      </div>
                    ))}
                  </div>
                )}

                <div
                  className={`text-[10px] text-right ${
                    m.sender === "user" ? "text-brand-foreground/70" : "text-muted-foreground"
                  }`}
                >
                  {m.time}
                </div>
              </div>
            </div>
          ))}

          {thinking && (
            <div className="flex items-center gap-2.5 text-xs text-muted-foreground p-2">
              <div className="flex gap-1">
                <span
                  className="size-1.5 rounded-full bg-brand animate-bounce"
                  style={{ animationDelay: "0ms" }}
                />
                <span
                  className="size-1.5 rounded-full bg-brand animate-bounce"
                  style={{ animationDelay: "150ms" }}
                />
                <span
                  className="size-1.5 rounded-full bg-brand animate-bounce"
                  style={{ animationDelay: "300ms" }}
                />
              </div>
              <span>AI is thinking…</span>
            </div>
          )}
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
              placeholder="Ask anything about tasks, velocity, blockers…"
              className="text-xs h-9"
              disabled={thinking}
            />
            <Button
              type="submit"
              size="icon"
              className="size-9 shrink-0"
              disabled={thinking || !input.trim()}
            >
              {thinking ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
            </Button>
          </form>
        </div>
      </SheetContent>
    </Sheet>
  );
}

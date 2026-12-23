import { useState } from "react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Calendar as CalendarIcon,
  Clock,
  CalendarDays,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { PriorityBadge, StatusBadge, UserAvatar } from "@/components/common/bits";
import { useApp } from "@/lib/store";
import { formatShortDate, isOverdue } from "@/lib/format";

export function CalendarView() {
  const { tasks, openTask, setNewTaskOpen, users } = useApp();
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(monthStart);
  const startDate = startOfWeek(monthStart);
  const endDate = endOfWeek(monthEnd);

  const days = eachDayOfInterval({ start: startDate, end: endDate });

  const prevMonth = () => setCurrentDate(subMonths(currentDate, 1));
  const nextMonth = () => setCurrentDate(addMonths(currentDate, 1));
  const todayMonth = () => setCurrentDate(new Date());

  const upcomingTasks = tasks
    .filter((t) => t.dueDate && t.status !== "completed")
    .sort((a, b) => (a.dueDate! > b.dueDate! ? 1 : -1))
    .slice(0, 6);

  const selectedDateTasks = selectedDate
    ? tasks.filter((t) => t.dueDate && isSameDay(parseISO(t.dueDate), selectedDate))
    : [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Calendar</h1>
          <p className="text-xs text-muted-foreground">
            Schedule, milestone deadlines, and timeline overview (click any date to view/add tasks)
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-1">
            <Button variant="ghost" size="icon" className="size-7" onClick={prevMonth}>
              <ChevronLeft className="size-4" />
            </Button>
            <span className="min-w-[120px] text-center text-xs font-semibold text-foreground">
              {format(currentDate, "MMMM yyyy")}
            </span>
            <Button variant="ghost" size="icon" className="size-7" onClick={nextMonth}>
              <ChevronRight className="size-4" />
            </Button>
          </div>

          <Button variant="outline" size="sm" onClick={todayMonth} className="h-9 text-xs">
            Today
          </Button>

          <Button onClick={() => setNewTaskOpen(true)} className="gap-1.5 h-9 text-xs">
            <Plus className="size-4" /> New Task
          </Button>
        </div>
      </div>

      {/* Grid with Calendar & Upcoming List */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        {/* Main Calendar Grid */}
        <div className="lg:col-span-3 overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          {/* Day of Week Headers */}
          <div className="grid grid-cols-7 border-b border-border bg-muted/40 text-center text-xs font-semibold text-muted-foreground py-2.5">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
              <div key={day}>{day}</div>
            ))}
          </div>

          {/* Date Cells */}
          <div className="grid grid-cols-7 divide-x divide-y divide-border/60">
            {days.map((day) => {
              const dayTasks = tasks.filter((t) => {
                if (!t.dueDate) return false;
                return isSameDay(parseISO(t.dueDate), day);
              });
              const isCurrentMonth = isSameMonth(day, monthStart);
              const isCurrentDay = isToday(day);

              return (
                <div
                  key={day.toISOString()}
                  onClick={() => setSelectedDate(day)}
                  className={`group relative min-h-[105px] p-2 flex flex-col justify-between cursor-pointer transition-colors hover:bg-accent/40 ${
                    !isCurrentMonth ? "bg-muted/20 text-muted-foreground/50" : "bg-card"
                  } ${isCurrentDay ? "bg-brand/5 ring-1 ring-inset ring-brand/30" : ""}`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`grid size-6 place-items-center rounded-full text-xs font-semibold ${
                        isCurrentDay ? "bg-brand text-brand-foreground" : "text-foreground"
                      }`}
                    >
                      {format(day, "d")}
                    </span>
                    <div className="flex items-center gap-1">
                      {dayTasks.length > 0 && (
                        <span className="text-[10px] text-muted-foreground font-mono">
                          {dayTasks.length} {dayTasks.length === 1 ? "task" : "tasks"}
                        </span>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-5 opacity-0 group-hover:opacity-100 transition-opacity p-0"
                        onClick={(e) => {
                          e.stopPropagation();
                          setNewTaskOpen(true, { dueDate: format(day, "yyyy-MM-dd") });
                        }}
                        title="Add task for this date"
                      >
                        <Plus className="size-3 text-muted-foreground hover:text-foreground" />
                      </Button>
                    </div>
                  </div>

                  <div className="mt-1.5 space-y-1 flex-1">
                    {dayTasks.slice(0, 3).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openTask(t.id);
                        }}
                        className="w-full text-left truncate rounded bg-muted/60 hover:bg-accent px-1.5 py-0.5 text-[10px] font-medium text-foreground transition-colors flex items-center gap-1 border border-border/40"
                      >
                        <span
                          className={`size-1.5 rounded-full shrink-0 ${
                            t.status === "completed"
                              ? "bg-success"
                              : t.priority === "urgent"
                                ? "bg-danger"
                                : "bg-brand"
                          }`}
                        />
                        <span className="truncate">{t.title}</span>
                      </button>
                    ))}
                    {dayTasks.length > 3 && (
                      <span className="text-[9px] text-muted-foreground px-1 block">
                        +{dayTasks.length - 3} more
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Upcoming Deadlines Sidebar */}
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-4 shadow-xs space-y-3">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
              <Clock className="size-4 text-brand" /> Upcoming Deadlines
            </h2>

            <div className="space-y-2.5">
              {upcomingTasks.map((t) => {
                const assignee = users.find((u) => u.id === t.assigneeId);
                const isLate = isOverdue(t.dueDate, t.status);

                return (
                  <div
                    key={t.id}
                    onClick={() => openTask(t.id)}
                    className="group cursor-pointer rounded-lg border border-border/70 bg-surface/50 p-2.5 hover:bg-surface hover:border-brand/40 transition-all text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-[10px] text-muted-foreground">{t.key}</span>
                      <PriorityBadge priority={t.priority} />
                    </div>
                    <p className="font-medium text-foreground truncate group-hover:text-brand transition-colors">
                      {t.title}
                    </p>
                    <div className="flex items-center justify-between text-[10px] text-muted-foreground pt-0.5">
                      <span className={isLate ? "font-semibold text-danger" : ""}>
                        Due {formatShortDate(t.dueDate)}
                      </span>
                      <UserAvatar user={assignee} size="xs" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Selected Date Modal */}
      <Dialog open={!!selectedDate} onOpenChange={(o) => !o && setSelectedDate(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="size-5 text-brand" />
              {selectedDate ? format(selectedDate, "EEEE, MMMM d, yyyy") : ""}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Scheduled Tasks ({selectedDateTasks.length})
              </h3>
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs gap-1"
                onClick={() => {
                  if (selectedDate) {
                    const formattedDate = format(selectedDate, "yyyy-MM-dd");
                    setSelectedDate(null);
                    setNewTaskOpen(true, { dueDate: formattedDate });
                  }
                }}
              >
                <Plus className="size-3.5" /> Add Task
              </Button>
            </div>

            <div className="max-h-[260px] overflow-y-auto space-y-2 pr-1">
              {selectedDateTasks.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground border border-dashed border-border rounded-lg">
                  No tasks assigned for this date yet.
                </div>
              ) : (
                selectedDateTasks.map((t) => (
                  <div
                    key={t.id}
                    onClick={() => {
                      setSelectedDate(null);
                      openTask(t.id);
                    }}
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-border/80 bg-surface/50 p-2.5 text-xs hover:bg-surface hover:border-brand/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-foreground block truncate">{t.title}</span>
                      <span className="font-mono text-[10px] text-muted-foreground">{t.key}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <PriorityBadge priority={t.priority} />
                      <StatusBadge status={t.status} />
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedDate(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

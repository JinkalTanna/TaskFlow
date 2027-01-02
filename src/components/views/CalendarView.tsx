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
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { PriorityBadge, StatusBadge, UserAvatar } from "@/components/common/bits";
import { useApp } from "@/lib/store";
import { formatShortDate, isOverdue, toDateKey } from "@/lib/format";

export function CalendarView() {
  const { tasks, openTask, setNewTaskOpen, users, canEdit } = useApp();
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
            Task due dates by month. Select a date to see its tasks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg border border-border bg-card p-1">
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              onClick={prevMonth}
              aria-label="Previous month"
            >
              <ChevronLeft className="size-4" aria-hidden />
            </Button>
            <span className="min-w-[120px] text-center text-xs font-semibold text-foreground">
              {format(currentDate, "MMMM yyyy")}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="size-7"
              onClick={nextMonth}
              aria-label="Next month"
            >
              <ChevronRight className="size-4" aria-hidden />
            </Button>
          </div>

          <Button variant="outline" size="sm" onClick={todayMonth} className="h-9 text-xs">
            Today
          </Button>

          {canEdit && (
            <Button onClick={() => setNewTaskOpen(true)} className="gap-1.5 h-9 text-xs">
              <Plus className="size-4" aria-hidden /> New Task
            </Button>
          )}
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
                  className={`group relative min-w-0 min-h-[64px] sm:min-h-[105px] p-1 sm:p-2 flex flex-col cursor-pointer transition-colors hover:bg-accent/40 ${
                    !isCurrentMonth ? "bg-muted/20 text-muted-foreground" : "bg-card"
                  } ${isCurrentDay ? "bg-brand/5 ring-1 ring-inset ring-brand/30" : ""}`}
                >
                  <div className="flex items-center justify-between">
                    {/* Keyboard entry point; the click bubbles to the cell. */}
                    <button
                      type="button"
                      aria-label={`${format(day, "EEEE, MMMM d")}: ${dayTasks.length} ${
                        dayTasks.length === 1 ? "task" : "tasks"
                      }`}
                      aria-current={isCurrentDay ? "date" : undefined}
                      className={`grid size-6 place-items-center rounded-full text-xs font-semibold ${
                        isCurrentDay
                          ? "bg-brand text-brand-foreground"
                          : isCurrentMonth
                            ? "text-foreground"
                            : "text-muted-foreground"
                      }`}
                    >
                      {format(day, "d")}
                    </button>
                    {canEdit && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="hidden sm:inline-flex size-5 p-0 transition-opacity focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
                        onClick={(e) => {
                          e.stopPropagation();
                          setNewTaskOpen(true, { dueDate: toDateKey(day) });
                        }}
                        title="Add task for this date"
                        aria-label={`Add task due ${format(day, "MMMM d")}`}
                      >
                        <Plus className="size-3 text-muted-foreground" aria-hidden />
                      </Button>
                    )}
                  </div>

                  {/* Phones only have room for a count. */}
                  {dayTasks.length > 0 && (
                    <span className="mx-auto mt-1 rounded-full bg-muted px-1.5 text-[10px] font-semibold text-foreground sm:hidden">
                      {dayTasks.length}
                    </span>
                  )}

                  <div className="mt-1.5 hidden space-y-1 flex-1 sm:block">
                    {dayTasks.slice(0, 3).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openTask(t.id);
                        }}
                        className="w-full text-left rounded bg-muted/60 hover:bg-accent px-1.5 py-0.5 text-[10px] font-medium text-foreground transition-colors flex items-center gap-1 border border-border/40"
                      >
                        <span
                          className={`size-1.5 rounded-full shrink-0 ${
                            t.status === "completed"
                              ? "bg-success"
                              : t.priority === "urgent"
                                ? "bg-danger"
                                : "bg-brand"
                          }`}
                          aria-hidden
                        />
                        <span className="truncate">{t.title}</span>
                      </button>
                    ))}
                    {dayTasks.length > 3 && (
                      <span className="text-[10px] text-muted-foreground px-1 block">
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
              <Clock className="size-4 text-brand" aria-hidden /> Open Deadlines
            </h2>

            <div className="space-y-2.5">
              {upcomingTasks.length === 0 && (
                <p className="text-xs text-muted-foreground">No open tasks with a due date.</p>
              )}
              {upcomingTasks.map((t) => {
                const assignee = users.find((u) => u.id === t.assigneeId);
                const isLate = isOverdue(t.dueDate, t.status);

                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => openTask(t.id)}
                    className="group block w-full text-left rounded-lg border border-border/70 bg-surface/50 p-2.5 hover:bg-surface hover:border-brand/40 transition-all text-xs space-y-1.5"
                  >
                    <span className="flex items-center justify-between gap-1">
                      <span className="font-mono text-[10px] text-muted-foreground">{t.key}</span>
                      <PriorityBadge priority={t.priority} />
                    </span>
                    <span className="block font-medium text-foreground truncate group-hover:text-brand transition-colors">
                      {t.title}
                    </span>
                    <span className="flex items-center justify-between text-[10px] text-muted-foreground pt-0.5">
                      <span className={isLate ? "font-semibold text-danger" : ""}>
                        {isLate ? "Overdue: " : "Due "}
                        {formatShortDate(t.dueDate)}
                      </span>
                      <UserAvatar user={assignee} size="xs" />
                    </span>
                  </button>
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
            <DialogDescription className="sr-only">Tasks due on this date</DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                Scheduled Tasks ({selectedDateTasks.length})
              </h3>
              {canEdit && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs gap-1"
                  onClick={() => {
                    if (!selectedDate) return;
                    setSelectedDate(null);
                    setNewTaskOpen(true, { dueDate: toDateKey(selectedDate) });
                  }}
                >
                  <Plus className="size-3.5" aria-hidden /> Add Task
                </Button>
              )}
            </div>

            <div className="max-h-[260px] overflow-y-auto space-y-2 pr-1">
              {selectedDateTasks.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground border border-dashed border-border rounded-lg">
                  No tasks due on this date.
                </div>
              ) : (
                selectedDateTasks.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setSelectedDate(null);
                      openTask(t.id);
                    }}
                    className="flex w-full text-left items-center justify-between gap-3 rounded-lg border border-border/80 bg-surface/50 p-2.5 text-xs hover:bg-surface hover:border-brand/40 transition-colors"
                  >
                    <span className="min-w-0">
                      <span className="font-medium text-foreground block truncate">{t.title}</span>
                      <span className="font-mono text-[10px] text-muted-foreground">{t.key}</span>
                    </span>
                    <span className="flex items-center gap-2 shrink-0">
                      <PriorityBadge priority={t.priority} />
                      <StatusBadge status={t.status} />
                    </span>
                  </button>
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

import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/shell/AppShell";
import { CalendarView } from "@/components/views/CalendarView";

export const Route = createFileRoute("/calendar")({
  component: CalendarPage,
});

function CalendarPage() {
  return (
    <AppShell>
      <CalendarView />
    </AppShell>
  );
}

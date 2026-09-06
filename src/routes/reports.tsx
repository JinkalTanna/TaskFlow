import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/shell/AppShell";
import { ReportsView } from "@/components/views/ReportsView";

export const Route = createFileRoute("/reports")({
  component: ReportsPage,
});

function ReportsPage() {
  return (
    <AppShell>
      <ReportsView />
    </AppShell>
  );
}

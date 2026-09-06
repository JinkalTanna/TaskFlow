import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/shell/AppShell";
import { TeamView } from "@/components/views/TeamView";

export const Route = createFileRoute("/team")({
  component: TeamPage,
});

function TeamPage() {
  return (
    <AppShell>
      <TeamView />
    </AppShell>
  );
}

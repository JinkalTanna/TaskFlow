import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/shell/AppShell";
import { ProjectDetailView } from "@/components/views/ProjectDetailView";

export const Route = createFileRoute("/projects/$id")({
  component: ProjectDetailPage,
});

function ProjectDetailPage() {
  const { id } = Route.useParams();
  return (
    <AppShell>
      <ProjectDetailView projectId={id} />
    </AppShell>
  );
}

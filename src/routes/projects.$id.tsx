import { createFileRoute } from "@tanstack/react-router";
import { ProjectDetailView } from "@/components/views/ProjectDetailView";

export const Route = createFileRoute("/projects/$id")({
  head: () => ({ meta: [{ title: "Project — TaskFlow" }] }),
  component: ProjectDetailPage,
});

function ProjectDetailPage() {
  const { id } = Route.useParams();
  return <ProjectDetailView projectId={id} />;
}

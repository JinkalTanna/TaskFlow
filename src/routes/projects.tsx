import { createFileRoute, Outlet, useMatch } from "@tanstack/react-router";
import { ProjectsView } from "@/components/views/ProjectsView";

export const Route = createFileRoute("/projects")({
  head: () => ({ meta: [{ title: "Projects — TaskFlow" }] }),
  component: ProjectsPage,
});

function ProjectsPage() {
  const isDetail = useMatch({ from: "/projects/$id", shouldThrow: false });
  if (isDetail) {
    return <Outlet />;
  }
  return <ProjectsView />;
}

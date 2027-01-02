import { createFileRoute } from "@tanstack/react-router";
import { DashboardView } from "@/components/views/DashboardView";

export const Route = createFileRoute("/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — TaskFlow" }] }),
  component: DashboardView,
});

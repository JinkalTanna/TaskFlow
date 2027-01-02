import { createFileRoute } from "@tanstack/react-router";
import { ReportsView } from "@/components/views/ReportsView";

export const Route = createFileRoute("/reports")({
  head: () => ({ meta: [{ title: "Reports — TaskFlow" }] }),
  component: ReportsView,
});

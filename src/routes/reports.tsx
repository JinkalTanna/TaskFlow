import { createFileRoute } from "@tanstack/react-router";
import { ReportsView } from "@/components/views/ReportsView";

export const Route = createFileRoute("/reports")({
  component: ReportsView,
});

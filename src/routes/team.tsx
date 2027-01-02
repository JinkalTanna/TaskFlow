import { createFileRoute } from "@tanstack/react-router";
import { TeamView } from "@/components/views/TeamView";

export const Route = createFileRoute("/team")({
  head: () => ({ meta: [{ title: "Team — TaskFlow" }] }),
  component: TeamView,
});

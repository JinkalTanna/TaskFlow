import { createFileRoute } from "@tanstack/react-router";
import { NotificationsView } from "@/components/views/NotificationsView";

export const Route = createFileRoute("/notifications")({
  head: () => ({ meta: [{ title: "Notifications — TaskFlow" }] }),
  component: NotificationsView,
});

import { createFileRoute } from "@tanstack/react-router";
import { SettingsView } from "@/components/views/SettingsView";

export const Route = createFileRoute("/settings")({
  head: () => ({ meta: [{ title: "Settings — TaskFlow" }] }),
  component: SettingsView,
});

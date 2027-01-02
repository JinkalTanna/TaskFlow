import { createFileRoute } from "@tanstack/react-router";
import { ProfileView } from "@/components/views/ProfileView";

export const Route = createFileRoute("/profile")({
  head: () => ({ meta: [{ title: "Profile — TaskFlow" }] }),
  component: ProfileView,
});

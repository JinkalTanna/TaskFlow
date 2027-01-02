import { createFileRoute } from "@tanstack/react-router";
import { RealityView } from "@/components/views/RealityView";

export const Route = createFileRoute("/reality")({
  head: () => ({ meta: [{ title: "Reality check — TaskFlow" }] }),
  component: RealityView,
});

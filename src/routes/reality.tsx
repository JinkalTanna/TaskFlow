import { createFileRoute } from "@tanstack/react-router";
import { RealityView } from "@/components/views/RealityView";

export const Route = createFileRoute("/reality")({ component: RealityView });

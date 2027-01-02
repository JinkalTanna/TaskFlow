import { createFileRoute } from "@tanstack/react-router";
import { CalendarView } from "@/components/views/CalendarView";

export const Route = createFileRoute("/calendar")({
  head: () => ({ meta: [{ title: "Calendar — TaskFlow" }] }),
  component: CalendarView,
});

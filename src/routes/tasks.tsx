import { createFileRoute } from "@tanstack/react-router";
import { TasksView } from "@/components/views/TasksView";

export const Route = createFileRoute("/tasks")({
  head: () => ({ meta: [{ title: "Tasks — TaskFlow" }] }),
  component: TasksView,
});

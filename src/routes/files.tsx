import { createFileRoute } from "@tanstack/react-router";
import { FilesView } from "@/components/views/FilesView";

export const Route = createFileRoute("/files")({
  head: () => ({ meta: [{ title: "Files — TaskFlow" }] }),
  component: FilesView,
});

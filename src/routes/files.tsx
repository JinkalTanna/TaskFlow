import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/shell/AppShell";
import { FilesView } from "@/components/views/FilesView";

export const Route = createFileRoute("/files")({
  component: FilesPage,
});

function FilesPage() {
  return (
    <AppShell>
      <FilesView />
    </AppShell>
  );
}

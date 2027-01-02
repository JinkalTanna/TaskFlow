import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Upload,
  Trash2,
  Download,
  FileText,
  FileImage,
  FileSpreadsheet,
  FileCode,
  File as FileIcon,
  FolderOpen,
  Loader2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { PageHeader, UserAvatar, EmptyState } from "@/components/common/bits";
import { useApp } from "@/lib/store";
import { cn } from "@/lib/utils";
import { bytes, formatDate } from "@/lib/format";
import { toast } from "sonner";
import type { TaskFile } from "@/data/types";

const fileStyles: Record<string, { icon: typeof FileIcon; className: string }> = {
  Figma: { icon: FileCode, className: "text-purple-500 bg-purple-50 dark:bg-purple-950/30" },
  PDF: { icon: FileText, className: "text-danger bg-danger-soft" },
  Markdown: { icon: FileCode, className: "text-info bg-info-soft" },
  CSV: { icon: FileSpreadsheet, className: "text-success bg-success-soft" },
  Image: { icon: FileImage, className: "text-brand bg-brand-soft" },
  Document: { icon: FileText, className: "text-info bg-info-soft" },
  Spreadsheet: { icon: FileSpreadsheet, className: "text-success bg-success-soft" },
};

function FileRow({ file }: { file: TaskFile }) {
  const { users, projects, canEdit, getFileUrl, removeFile } = useApp();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const style = fileStyles[file.type] ?? {
    icon: FileIcon,
    className: "text-muted-foreground bg-muted",
  };
  const uploader = users.find((u) => u.id === file.uploadedById);
  const project = projects.find((p) => p.id === file.projectId);

  const download = async () => {
    const url = await getFileUrl(file.id);
    if (!url) return;
    // Storage serves the file as an attachment when `download` is set. A link click
    // (unlike window.open after an await) isn't stopped by popup blockers.
    const link = document.createElement("a");
    link.href = `${url}&download=${encodeURIComponent(file.name)}`;
    link.rel = "noopener";
    link.click();
  };

  const remove = async () => {
    if (await removeFile(file.id)) toast.success(`${file.name} deleted`);
  };

  return (
    <div className="flex items-center gap-4 rounded-lg border border-border/70 bg-card px-4 py-3 transition-all hover:border-brand/30 hover:bg-surface">
      <div className={cn("grid size-10 shrink-0 place-items-center rounded-lg", style.className)}>
        <style.icon className="size-5" />
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{file.name}</p>
        <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
          {file.type} · {bytes(file.size)}
          {project ? ` · ${project.name}` : ""}
        </p>
      </div>

      <div className="hidden items-center gap-2 sm:flex">
        <UserAvatar user={uploader} size="xs" />
        <span className="text-xs text-muted-foreground">{uploader?.name ?? "Former member"}</span>
      </div>

      <span className="hidden text-xs text-muted-foreground lg:block">
        {formatDate(file.uploadedAt)}
      </span>

      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="size-8"
          aria-label={`Download ${file.name}`}
          onClick={() => void download()}
        >
          <Download className="size-4" />
        </Button>
        {canEdit && (
          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-muted-foreground hover:text-danger"
            aria-label={`Delete ${file.name}`}
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="size-4" />
          </Button>
        )}
      </div>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {file.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. The file will be permanently deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-danger text-white hover:bg-danger/90"
              onClick={() => void remove()}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export function FilesView() {
  const { files, projects, canEdit, uploadFile } = useApp();
  const [chosenProjectId, setChosenProjectId] = useState("");
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Falls back to the first project until the user picks one (or if theirs is deleted).
  const projectId = projects.some((p) => p.id === chosenProjectId)
    ? chosenProjectId
    : (projects[0]?.id ?? "");
  const canUpload = canEdit && Boolean(projectId);

  const upload = async (list: File[]) => {
    if (!list.length || !canUpload || uploading) return;
    setUploading(true);
    let saved = 0;
    // The store reports each failure (including files over 25 MB).
    for (const file of list) {
      if (await uploadFile(file, { projectId })) saved += 1;
    }
    setUploading(false);
    if (saved) toast.success(`${saved} file${saved === 1 ? "" : "s"} uploaded`);
  };

  const totalSize = files.reduce((acc, f) => acc + f.size, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Files"
        description={`${files.length} file${files.length === 1 ? "" : "s"} · ${bytes(totalSize)} total`}
      />

      {canEdit && !projectId && (
        <p className="rounded-lg border border-border bg-muted/40 px-4 py-3 text-sm text-muted-foreground">
          Files belong to a project.{" "}
          <Link to="/projects" className="font-medium text-brand underline">
            Create a project
          </Link>{" "}
          to start uploading.
        </p>
      )}

      {canUpload && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <Label htmlFor="file-project" className="text-sm">
              Upload to
            </Label>
            <Select value={projectId} onValueChange={setChosenProjectId}>
              <SelectTrigger id="file-project" className="w-64 max-w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <input
            ref={inputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              const picked = Array.from(e.target.files ?? []);
              // Reset so picking the same file again fires another change event.
              e.target.value = "";
              void upload(picked);
            }}
          />
          <button
            type="button"
            // Not `disabled`: a disabled element may let a dropped file navigate away.
            aria-disabled={uploading}
            onClick={() => !uploading && inputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void upload(Array.from(e.dataTransfer.files));
            }}
            className={cn(
              "flex w-full cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-all aria-disabled:cursor-wait",
              dragging
                ? "border-brand bg-brand-soft/50 text-brand"
                : "border-border bg-surface text-muted-foreground hover:border-brand/40 hover:bg-brand-soft/20",
            )}
          >
            <span
              className={cn(
                "grid size-12 place-items-center rounded-full transition-colors",
                dragging ? "bg-brand text-brand-foreground" : "bg-muted",
              )}
            >
              {uploading ? (
                <Loader2 className="size-5 animate-spin" />
              ) : (
                <Upload className="size-5" />
              )}
            </span>
            <span className="text-sm font-medium">
              {uploading ? "Uploading…" : "Drop files here or click to browse"}
            </span>
            <span className="text-xs">Maximum file size: 25 MB</span>
          </button>
        </div>
      )}

      {files.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="No files yet"
          description="Files uploaded to your projects will appear here."
        />
      ) : (
        <Card className="border-border/80 shadow-sm">
          <CardContent className="space-y-1 p-2">
            {files.map((file) => (
              <FileRow key={file.id} file={file} />
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

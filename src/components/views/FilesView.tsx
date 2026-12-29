import { useState, useRef } from "react";
import {
  Upload,
  Trash2,
  Download,
  FileText,
  FileImage,
  FileSpreadsheet,
  FileCode,
  File,
  FolderOpen,
  MoreHorizontal,
  AlertCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";
import { formatDate } from "@/lib/format";
import { toast } from "sonner";
import type { TaskFile, User } from "@/data/types";

const fileTypeIcon: Record<string, typeof File> = {
  Figma: FileCode,
  PDF: FileText,
  Markdown: FileCode,
  CSV: FileSpreadsheet,
  Image: FileImage,
  Document: FileText,
  Spreadsheet: FileSpreadsheet,
};

const fileTypeColor: Record<string, string> = {
  Figma: "text-purple-500 bg-purple-50 dark:bg-purple-950/30",
  PDF: "text-danger bg-danger-soft",
  Markdown: "text-info bg-info-soft",
  CSV: "text-success bg-success-soft",
  Image: "text-brand bg-brand-soft",
  Document: "text-info bg-info-soft",
  Spreadsheet: "text-success bg-success-soft",
};

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function FileRow({
  file,
  uploader,
  onDelete,
}: {
  file: TaskFile;
  uploader: User | undefined;
  onDelete: () => void;
}) {
  const [deleteOpen, setDeleteOpen] = useState(false);
  const Icon = fileTypeIcon[file.type] ?? File;
  const iconClass = fileTypeColor[file.type] ?? "text-muted-foreground bg-muted";

  return (
    <>
      <div className="group flex items-center gap-4 rounded-lg border border-border/70 bg-card px-4 py-3 transition-all hover:border-brand/30 hover:bg-surface hover:shadow-sm">
        {/* Icon */}
        <div className={cn("grid size-10 shrink-0 place-items-center rounded-lg", iconClass)}>
          <Icon className="size-5" />
        </div>

        {/* File info */}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">{file.name}</p>
          <div className="mt-0.5 flex items-center gap-2 text-[11px] text-muted-foreground">
            <span>{file.type}</span>
            <span>·</span>
            <span>{formatBytes(file.size)}</span>
          </div>
        </div>

        {/* Uploader */}
        <div className="hidden items-center gap-2 sm:flex">
          <UserAvatar user={uploader} size="xs" />
          <span className="text-xs text-muted-foreground">{uploader?.name ?? "Unknown"}</span>
        </div>

        {/* Date */}
        <span className="hidden text-xs text-muted-foreground lg:block">
          {formatDate(file.uploadedAt)}
        </span>

        {/* Actions */}
        <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label="Download file"
            onClick={() => toast.success(`Downloading ${file.name}…`)}
          >
            <Download className="size-4" />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="size-8">
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => toast.success(`Downloading ${file.name}…`)}>
                <Download className="size-4" /> Download
              </DropdownMenuItem>
              <DropdownMenuItem
                className="text-danger focus:text-danger"
                onClick={() => setDeleteOpen(true)}
              >
                <Trash2 className="size-4" /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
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
              onClick={() => {
                onDelete();
                toast.success("File deleted");
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function FilesView() {
  const { files, users, currentUser, workspaceId } = useApp();
  const [localFiles, setLocalFiles] = useState<TaskFile[]>(files);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileUpload = async (uploadedFiles: FileList | null) => {
    if (!uploadedFiles || uploadedFiles.length === 0) return;
    const file = uploadedFiles[0];
    if (!file) return;

    // Validation: max 50MB
    if (file.size > 50 * 1024 * 1024) {
      setUploadError("File too large. Maximum size is 50 MB.");
      return;
    }

    setUploadError(null);
    setUploading(true);

    try {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
      const typeMap: Record<string, string> = {
        pdf: "PDF",
        png: "Image",
        jpg: "Image",
        jpeg: "Image",
        csv: "CSV",
        xlsx: "Spreadsheet",
        md: "Markdown",
        docx: "Document",
        fig: "Figma",
      };

      const newFile: TaskFile = {
        id: `f-local-${Date.now()}`,
        name: file.name,
        type: typeMap[ext] ?? "Document",
        size: file.size,
        uploadedById: currentUser.id,
        uploadedAt: new Date().toISOString(),
        projectId: "p-1",
      };

      if (supabase && workspaceId) {
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
        const storagePath = `${workspaceId}/${Date.now()}-${safeName}`;
        const { error } = await supabase.storage
          .from("task-files")
          .upload(storagePath, file, { upsert: false });

        if (error) {
          setLocalFiles((prev) => [newFile, ...prev]);
          toast.warning(
            `Saved "${file.name}" locally. Create the "task-files" bucket in Supabase Storage to enable cloud uploads.`,
          );
          return;
        }

        setLocalFiles((prev) => [newFile, ...prev]);
        toast.success(`${file.name} uploaded to cloud storage`);
        return;
      }

      setLocalFiles((prev) => [newFile, ...prev]);
      toast.success(`${file.name} added locally`);
    } catch {
      toast.warning(
        `Could not upload "${file.name}" to cloud storage. It has been kept in this session.`,
      );
    } finally {
      setUploading(false);
    }
  };

  const totalSize = localFiles.reduce((acc, f) => acc + f.size, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Files"
        description={`${localFiles.length} files · ${formatBytes(totalSize)} total`}
        actions={
          <>
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                void handleFileUpload(e.target.files);
              }}
            />
            <Button
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="gap-1.5"
            >
              <Upload className="size-4" />
              {uploading ? "Uploading…" : "Upload File"}
            </Button>
          </>
        }
      />

      {/* Upload error */}
      {uploadError && (
        <div className="flex items-center gap-2 rounded-lg border border-danger/30 bg-danger-soft px-4 py-3 text-sm text-danger">
          <AlertCircle className="size-4 shrink-0" />
          {uploadError}
          <button
            className="ml-auto text-danger/70 hover:text-danger"
            onClick={() => setUploadError(null)}
          >
            ✕
          </button>
        </div>
      )}

      {/* Drop zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void handleFileUpload(e.dataTransfer.files);
        }}
        onClick={() => fileInputRef.current?.click()}
        className={cn(
          "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-10 text-center transition-all",
          dragging
            ? "border-brand bg-brand-soft/50 text-brand"
            : "border-border bg-surface text-muted-foreground hover:border-brand/40 hover:bg-brand-soft/20",
        )}
      >
        <div
          className={cn(
            "grid size-12 place-items-center rounded-full transition-colors",
            dragging ? "bg-brand text-brand-foreground" : "bg-muted",
          )}
        >
          {uploading ? (
            <div className="size-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
          ) : (
            <Upload className="size-5" />
          )}
        </div>
        <div>
          <p className="text-sm font-medium">
            {uploading ? "Uploading…" : "Drop files here or click to browse"}
          </p>
          <p className="mt-0.5 text-xs">Maximum file size: 50 MB</p>
        </div>
      </div>

      {/* File list */}
      {localFiles.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="No files yet"
          description="Upload files to share them with your team across projects."
          action={
            <Button onClick={() => fileInputRef.current?.click()} className="gap-1.5">
              <Upload className="size-4" /> Upload File
            </Button>
          }
        />
      ) : (
        <Card className="border-border/80 shadow-sm">
          <CardContent className="p-2 space-y-1">
            {/* Table header */}
            <div className="hidden grid-cols-[2fr_1fr_1fr_1fr_auto] items-center gap-4 px-4 py-2 text-[11px] font-medium uppercase tracking-wide text-muted-foreground sm:grid">
              <span>Name</span>
              <span>Uploaded by</span>
              <span>Date</span>
              <span>Size</span>
              <span />
            </div>
            {localFiles.map((file) => {
              const uploader = users.find((u) => u.id === file.uploadedById);
              return (
                <FileRow
                  key={file.id}
                  file={file}
                  uploader={uploader}
                  onDelete={() => setLocalFiles((prev) => prev.filter((f) => f.id !== file.id))}
                />
              );
            })}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

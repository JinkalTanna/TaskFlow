import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Toggle existing labels or type a new one. */
export function LabelPicker({
  id,
  value,
  options,
  onChange,
  disabled = false,
}: {
  id: string;
  value: string[];
  options: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const all = [...new Set([...options, ...value])].sort((a, b) => a.localeCompare(b));
  const shown = disabled ? value : all;

  const toggle = (label: string) =>
    onChange(value.includes(label) ? value.filter((l) => l !== label) : [...value, label]);

  const add = () => {
    const typed = draft.trim();
    if (!typed) return;
    const label = all.find((l) => l.toLowerCase() === typed.toLowerCase()) ?? typed;
    if (!value.includes(label)) onChange([...value, label]);
    setDraft("");
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5">
        {shown.map((label) => {
          const active = value.includes(label);
          return (
            <button
              key={label}
              type="button"
              aria-pressed={active}
              disabled={disabled}
              onClick={() => toggle(label)}
              className={cn(
                "inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs transition-colors",
                active
                  ? "bg-brand font-medium text-brand-foreground"
                  : "bg-muted text-muted-foreground hover:text-foreground",
              )}
            >
              {active && <Check className="size-3" aria-hidden />}
              {label}
            </button>
          );
        })}
        {disabled && shown.length === 0 && (
          <span className="text-xs text-muted-foreground">No labels</span>
        )}
      </div>
      {!disabled && (
        <div className="flex gap-2">
          <Input
            id={id}
            value={draft}
            maxLength={40}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter") return;
              e.preventDefault();
              add();
            }}
            // A typed label is kept even if the user submits without pressing Add.
            onBlur={add}
            placeholder="New label…"
            aria-label="New label"
            className="h-8 text-xs"
          />
          <Button type="button" size="sm" variant="secondary" className="h-8 gap-1" onClick={add}>
            <Plus className="size-3.5" aria-hidden /> Add
          </Button>
        </div>
      )}
    </div>
  );
}

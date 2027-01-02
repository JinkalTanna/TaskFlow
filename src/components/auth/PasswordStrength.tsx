import { cn } from "@/lib/utils";
import { MIN_PASSWORD_LENGTH } from "@/components/auth/validation";

const levels = ["", "bg-danger", "bg-warning", "bg-brand/70", "bg-success"];
const labels = ["", "Weak", "Fair", "Good", "Strong"];

export function PasswordStrength({ password }: { password: string }) {
  if (!password) return null;
  const checks = [
    { label: `${MIN_PASSWORD_LENGTH}+ chars`, pass: password.length >= MIN_PASSWORD_LENGTH },
    { label: "Uppercase", pass: /[A-Z]/.test(password) },
    { label: "Number", pass: /[0-9]/.test(password) },
    { label: "Symbol", pass: /[^a-zA-Z0-9]/.test(password) },
  ];
  const passed = checks.filter((check) => check.pass);
  const score = passed.length;

  return (
    <div className="space-y-1">
      <div className="flex gap-1" aria-hidden>
        {[1, 2, 3, 4].map((level) => (
          <div
            key={level}
            className={cn(
              "h-1 flex-1 rounded-full transition-all",
              level <= score ? levels[score] : "bg-muted",
            )}
          />
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
        <span className="truncate">{passed.map((check) => check.label).join(" · ")}</span>
        <span className="shrink-0">
          Strength: <strong className="text-foreground">{labels[score] || "Weak"}</strong>
        </span>
      </div>
    </div>
  );
}

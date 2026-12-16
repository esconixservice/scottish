import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface StateMessageProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
  tone?: "empty" | "error";
  compact?: boolean;
}

/** Empty and error states for public screens. */
export function StateMessage({ icon: Icon, title, description, action, tone = "empty", compact = false }: StateMessageProps) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex flex-col items-center justify-center px-6 text-center motion-safe:animate-fade-up ${compact ? "py-6" : "py-10"}`}
    >
      <span
        className={`grid size-14 place-items-center rounded-full border ${
          tone === "error" ? "border-danger/40 bg-danger/10 text-danger" : "border-felt/40 bg-felt/12 text-felt-bright"
        }`}
      >
        <Icon aria-hidden strokeWidth={1.75} className="size-6" />
      </span>
      <p className="mt-4 font-display text-xl font-semibold text-text">{title}</p>
      {description && <p className="mt-1.5 max-w-72 text-sm text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/** Shimmering placeholder block. */
export function Shimmer({ className = "" }: { className?: string }) {
  return (
    <span aria-hidden className={`relative block overflow-hidden bg-surface ${className}`}>
      <span className="bg-shimmer absolute inset-0 motion-safe:animate-shimmer" />
    </span>
  );
}

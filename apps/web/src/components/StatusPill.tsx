export type StatusPillVariant = "available" | "full" | "busy" | "booked" | "held" | "maintenance";

const LABELS: Record<StatusPillVariant, string> = {
  available: "Free",
  full: "Full",
  busy: "In play",
  booked: "Booked",
  held: "Held",
  maintenance: "Maintenance",
};

const STYLES: Record<StatusPillVariant, string> = {
  available: "bg-felt/18 text-felt-bright ring-1 ring-felt/50",
  full: "bg-text/8 text-muted",
  busy: "bg-ink/70 text-yellow ring-1 ring-yellow/40",
  booked: "bg-text/8 text-muted",
  held: "bg-ink/70 text-text ring-1 ring-text/20",
  maintenance: "bg-ink/60 text-muted ring-1 ring-text/15",
};

const DOTS: Partial<Record<StatusPillVariant, string>> = {
  available: "bg-felt-bright",
  busy: "bg-yellow",
};

interface StatusPillProps {
  variant: StatusPillVariant;
  /** Overrides the default label, e.g. "In play · 12:04". */
  label?: string;
  size?: "md" | "sm";
}

export function StatusPill({ variant, label, size = "md" }: StatusPillProps) {
  const dot = DOTS[variant];
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full font-bold whitespace-nowrap tabular-nums ${
        size === "sm" ? "gap-1 px-2 py-0.5 text-[10px]" : "gap-1.5 px-2.5 py-1 text-[11px]"
      } ${STYLES[variant]}`}
    >
      {dot && (
        <span aria-hidden className="relative flex size-1.5">
          <span className={`absolute inset-0 rounded-full motion-safe:animate-ping-soft ${dot}`} />
          <span className={`relative size-1.5 rounded-full ${dot}`} />
        </span>
      )}
      {label ?? LABELS[variant]}
    </span>
  );
}

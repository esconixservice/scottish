import { ArrowLeft } from "lucide-react";
import Link from "next/link";

/**
 * "← Home", "← Change game": the back arrow at the top of every page but the
 * home page. `iconOnly` shows just the round arrow (the label stays for screen
 * readers and as a tooltip), for headers that put it on one line with the title.
 */
export function BackLink({ href, label, iconOnly = false, className = "" }: { href: string; label: string; iconOnly?: boolean; className?: string }) {
  return (
    <Link
      href={href}
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
      className={`group inline-flex shrink-0 items-center gap-2 rounded-full text-sm font-semibold text-text/80 transition-colors outline-none hover:text-text focus-visible:ring-2 focus-visible:ring-felt-bright ${iconOnly ? "" : "-ml-1 h-10 pr-3 pl-1"} ${className}`}
    >
      <span className={`grid place-items-center rounded-full border border-text/20 bg-ink/40 backdrop-blur-sm transition-colors group-hover:border-text/45 ${iconOnly ? "size-10" : "size-8"}`}>
        <ArrowLeft aria-hidden className="size-4 transition-transform group-hover:-translate-x-0.5" />
      </span>
      {!iconOnly && label}
    </Link>
  );
}

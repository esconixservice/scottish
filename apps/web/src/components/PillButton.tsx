import Link from "next/link";
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from "react";

/**
 * cta: yellow, the one primary action in view (Book now, Pay).
 * felt: green brand action. ghost: outlined secondary. quiet: text-like.
 */
type Variant = "cta" | "felt" | "ghost" | "quiet";
type Size = "md" | "sm";

const VARIANTS: Record<Variant, string> = {
  cta: "bg-yellow text-ink shadow-cta hover:brightness-105 disabled:bg-yellow/50",
  felt: "bg-felt text-text shadow-glow hover:bg-felt-bright/90 disabled:bg-felt/50",
  ghost: "border border-text/20 text-text hover:border-text/45 hover:bg-text/5",
  quiet: "text-text/80 hover:bg-text/8 hover:text-text",
};

const SIZES: Record<Size, string> = {
  md: "h-12 px-6 text-sm",
  sm: "h-9 px-4 text-xs",
};

const BASE =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-full font-bold tracking-wide transition-[transform,background-color,border-color,filter] duration-200 outline-none focus-visible:ring-2 focus-visible:ring-felt-bright focus-visible:ring-offset-2 focus-visible:ring-offset-ink active:scale-[0.97] disabled:cursor-not-allowed disabled:active:scale-100";

interface PillButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  children: ReactNode;
}

export function PillButton({ variant = "cta", size = "md", className = "", type = "button", children, ...button }: PillButtonProps) {
  return (
    <button type={type} className={`${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${className}`} {...button}>
      {children}
    </button>
  );
}

interface PillLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> {
  href: string;
  variant?: Variant;
  size?: Size;
  children: ReactNode;
}

/** Internal routes use next/link; external links open in a new tab. */
export function PillLink({ href, variant = "cta", size = "md", className = "", children, ...anchor }: PillLinkProps) {
  const classes = `${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${className}`;
  if (/^(https?:|tel:|mailto:)/.test(href)) {
    const external = href.startsWith("http");
    return (
      <a href={href} className={classes} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})} {...anchor}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={classes} {...anchor}>
      {children}
    </Link>
  );
}

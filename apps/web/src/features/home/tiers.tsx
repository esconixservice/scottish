import type { MembershipTier } from "@scottish/shared";
import { Check } from "lucide-react";
import type { CSSProperties } from "react";

/** Metallic fill for a plan tier: token gradients for silver and gold, the admin's colour for custom. */
export function tierFill(tier: MembershipTier, tierColor: string): { className: string; style?: CSSProperties } {
  if (tier === "gold") return { className: "bg-metal-gold" };
  if (tier === "custom" && tierColor) {
    return {
      className: "",
      style: { backgroundImage: `linear-gradient(135deg, ${tierColor} 0%, color-mix(in srgb, ${tierColor} 55%, var(--black)) 55%, ${tierColor} 100%)` },
    };
  }
  return { className: "bg-metal-silver" };
}

/** Round metallic tick shown before a plan name. */
export function TierTick({ tier, tierColor, className = "size-4" }: { tier: MembershipTier; tierColor: string; className?: string }) {
  const fill = tierFill(tier, tierColor);
  return (
    <span aria-hidden className={`inline-flex shrink-0 items-center justify-center rounded-full shadow-[inset_0_1px_0_color-mix(in_srgb,var(--white)_60%,transparent)] ${fill.className} ${className}`} style={fill.style}>
      <Check strokeWidth={3.5} className="size-[62%] text-ink" />
    </span>
  );
}

"use client";

import { formatInr, type PublicMembershipPlanDto } from "@scottish/shared";
import { motion } from "framer-motion";
import { Crown, MessageCircle, Phone } from "lucide-react";
import { useState } from "react";
import { BottomSheet } from "@/components/BottomSheet";
import { float, riseItem } from "@/components/motion/Reveal";
import { useMembershipPlans, usePublicSettings } from "@/hooks/use-live-data";
import { telLink, whatsappLink } from "@/lib/brand";
import { TierTick } from "./tiers";

/**
 * Membership banner on the home page: plan names with a metallic tick, and
 * "View Plans", which opens the full list in a sheet on the same page.
 */
export function MembershipCard({ className = "" }: { className?: string }) {
  const plans = useMembershipPlans();
  const [open, setOpen] = useState(false);
  const list = plans.data ?? [];
  // The card art shows the club's own tiers: silver behind, gold in front, or the first and last plans.
  const cardNames = {
    back: list.find((plan) => plan.tier === "silver")?.name ?? list[0]?.name ?? "Silver",
    front: list.find((plan) => plan.tier === "gold")?.name ?? list.at(-1)?.name ?? "Gold",
  };

  // The sheet sits outside the card: the card's backdrop-filter would otherwise trap its fixed positioning.
  return (
    <>
    <motion.section
      variants={riseItem}
      whileHover={{ y: -4 }}
      aria-labelledby="membership-title"
      className={`glass-card relative isolate flex min-h-0 overflow-hidden border border-olive shadow-[0_18px_40px_-20px_var(--black)] ${className}`}
    >
      <span aria-hidden className="absolute -top-16 -left-16 -z-10 size-48 rounded-full bg-olive/55 blur-3xl" />

      <div className="flex min-h-0 min-w-0 flex-1 flex-col p-[clamp(0.85rem,2.2vh,1.4rem)]">
        <h2 id="membership-title" className="flex items-center gap-2 font-display text-[clamp(1.3rem,min(3.5vh,6.2vw),1.9rem)] leading-tight font-semibold text-text">
          Membership
          <Crown aria-hidden strokeWidth={2.2} className="size-[0.85em] shrink-0 text-yellow" />
        </h2>

        <div className="mt-[clamp(0.4rem,1.2vh,0.8rem)] min-h-0 flex-1 overflow-hidden">
          {plans.isPending ? (
            <div className="space-y-2" aria-label="Loading plans">
              <span className="block h-3.5 w-32 rounded-full bg-text/10" />
              <span className="block h-3.5 w-24 rounded-full bg-text/10" />
            </div>
          ) : plans.isError ? (
            <p className="text-[clamp(0.75rem,1.8vh,0.875rem)] text-text/70">Couldn&apos;t load plans. Ask us at the counter.</p>
          ) : list.length === 0 ? (
            <p className="text-[clamp(0.75rem,1.8vh,0.875rem)] text-text/70">Plans coming soon. Ask us at the counter.</p>
          ) : (
            <ul className="space-y-[clamp(0.2rem,0.8vh,0.4rem)]">
              {list.slice(0, 3).map((plan) => (
                <li key={plan.id} className="flex items-center gap-2 text-[clamp(0.8rem,2vh,0.95rem)] font-semibold text-text">
                  <TierTick tier={plan.tier} tierColor={plan.tierColor} />
                  <span className="truncate">{plan.name}</span>
                </li>
              ))}
              {list.length > 3 && <li className="pl-6 text-xs text-text/60">+{list.length - 3} more</li>}
            </ul>
          )}
        </div>

        {list.length > 0 && (
          <motion.button
            type="button"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setOpen(true)}
            aria-haspopup="dialog"
            className="mt-[clamp(0.4rem,1.2vh,0.8rem)] inline-flex h-[clamp(2.1rem,5vh,2.5rem)] shrink-0 items-center self-start rounded-full bg-yellow [text-shadow:none] px-[clamp(0.9rem,2.4vh,1.25rem)] text-[clamp(0.75rem,1.8vh,0.875rem)] font-bold text-ink shadow-cta outline-none focus-visible:ring-2 focus-visible:ring-yellow focus-visible:ring-offset-2 focus-visible:ring-offset-ink"
          >
            View Plans
          </motion.button>
        )}
      </div>

      <MemberCardsVisual className="w-[38%] max-w-48 shrink-0" back={cardNames.back} front={cardNames.front} />
    </motion.section>
    <PlansSheet open={open} onClose={() => setOpen(false)} plans={list} />
    </>
  );
}

/**
 * Two tilted member cards drawn with CSS, detailed like real ones: the club
 * name, the tier, a chip, a member number and an expiry date. Text is sized
 * in container units (cqw), so it scales with the card at every screen size.
 */
function MemberCardsVisual({ className = "", back = "Silver", front = "Gold" }: { className?: string; back?: string; front?: string }) {
  return (
    <div aria-hidden className={`relative ${className}`}>
      <div className="absolute top-1/2 left-[2%] w-[78%] -translate-y-[62%] -rotate-[14deg]">
        <motion.div {...float(5, 5.2)} className="@container relative flex aspect-[1.586] flex-col justify-between overflow-hidden rounded-[10%/16%] border-2 border-silver bg-ink p-[8%] shadow-[0_10px_24px_-8px_var(--black)]">
          <span className="absolute inset-0 bg-[linear-gradient(115deg,transparent_40%,color-mix(in_srgb,var(--white)_9%,transparent)_50%,transparent_60%)]" />
          <div className="relative flex items-start justify-between">
            <span className="font-display text-[9cqw] leading-none font-bold tracking-[0.06em] text-silver">SCOTTISH</span>
            <span className="text-[6.5cqw] leading-none font-extrabold tracking-[0.18em] text-silver/80 uppercase">{back}</span>
          </div>
          <Chip />
          <div className="relative">
            <span className="block text-[7.5cqw] leading-none font-bold tracking-[0.14em] text-silver/90 tabular-nums">0418 2290 7731</span>
            <span className="mt-[3%] block text-[5cqw] leading-none font-semibold tracking-[0.2em] text-silver/55">MEMBER · VALID 12/27</span>
          </div>
        </motion.div>
      </div>
      <div className="absolute top-1/2 right-[4%] w-[78%] -translate-y-[22%] rotate-[9deg]">
        <motion.div {...float(7, 4.2, 0.6)} className="@container relative flex aspect-[1.586] flex-col justify-between overflow-hidden rounded-[10%/16%] bg-metal-gold p-[8%] shadow-[0_14px_28px_-8px_var(--black)]">
          <span className="absolute inset-0 bg-[linear-gradient(115deg,transparent_35%,color-mix(in_srgb,var(--white)_35%,transparent)_48%,transparent_60%)]" />
          <div className="relative flex items-start justify-between">
            <span className="flex items-center gap-[3%]">
              <Crown className="size-[11cqw] text-ink/85" strokeWidth={2.4} />
              <span className="font-display text-[9cqw] leading-none font-bold tracking-[0.06em] text-ink/85">SCOTTISH</span>
            </span>
            <span className="text-[6.5cqw] leading-none font-extrabold tracking-[0.18em] text-ink/70 uppercase">{front}</span>
          </div>
          <Chip />
          <div className="relative flex items-end justify-between">
            <span>
              <span className="block text-[7.5cqw] leading-none font-bold tracking-[0.14em] text-ink/80 tabular-nums">0427 8812 0063</span>
              <span className="mt-[3%] block text-[5cqw] leading-none font-semibold tracking-[0.2em] text-ink/60">{front.toUpperCase()} MEMBER</span>
            </span>
            <span className="text-right text-[4.5cqw] leading-tight font-bold tracking-[0.12em] text-ink/60">
              VALID
              <br />
              12/27
            </span>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

/** The card's contact chip: a small metal plate with its contact lines. */
function Chip() {
  return (
    <span className="relative block h-[19%] w-[17%] overflow-hidden rounded-[18%] bg-[linear-gradient(135deg,#f6e3a1,#b8913a_55%,#f1d88a)] shadow-[inset_0_0_0_1px_color-mix(in_srgb,var(--black)_25%,transparent)]">
      <span className="absolute inset-x-0 top-1/3 h-px bg-ink/30" />
      <span className="absolute inset-x-0 top-2/3 h-px bg-ink/30" />
      <span className="absolute inset-y-0 left-1/2 w-px bg-ink/30" />
    </span>
  );
}

function PlansSheet({ open, onClose, plans }: { open: boolean; onClose: () => void; plans: PublicMembershipPlanDto[] }) {
  const contact = usePublicSettings().data?.contact;
  const call = contact ? telLink(contact.phone) : null;

  return (
    <BottomSheet open={open} onClose={onClose} title="Membership plans" description="Join at the counter, or message us on WhatsApp.">
      <ul className="mt-4 space-y-3">
        {plans.map((plan) => {
          const whatsapp = contact ? whatsappLink(contact.whatsapp || contact.phone, `Hi! I'd like to join the ${plan.name} membership.`) : null;
          return (
            <li key={plan.id} className="rounded-2xl border border-text/10 bg-ink/60 p-4">
              <div className="flex items-start justify-between gap-3">
                <p className="flex min-w-0 items-center gap-2 text-base font-bold text-text">
                  <TierTick tier={plan.tier} tierColor={plan.tierColor} className="size-5" />
                  <span className="truncate">{plan.name}</span>
                </p>
                <p className="shrink-0 text-right">
                  <span className="block font-display text-2xl leading-none font-semibold text-yellow">{formatInr(plan.price)}</span>
                  <span className="text-xs text-muted">{plan.duration}</span>
                </p>
              </div>
              {plan.benefits.length > 0 && (
                <ul className="mt-3 space-y-1.5 text-sm text-text/85">
                  {plan.benefits.map((benefit) => (
                    <li key={benefit} className="flex gap-2">
                      <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-felt-bright" />
                      {benefit}
                    </li>
                  ))}
                </ul>
              )}
              {!call && !whatsapp && <p className="mt-4 text-xs font-semibold text-text/70">Ask at the counter to join.</p>}
              {(call || whatsapp) && (
                <div className="mt-4 flex gap-2">
                  {whatsapp && (
                    <a href={whatsapp} target="_blank" rel="noreferrer" className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full bg-yellow text-sm font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-yellow focus-visible:ring-offset-2 focus-visible:ring-offset-surface">
                      <MessageCircle aria-hidden className="size-4" /> WhatsApp
                    </a>
                  )}
                  {call && (
                    <a href={call} className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-full border border-text/25 text-sm font-bold text-text outline-none hover:bg-text/5 focus-visible:ring-2 focus-visible:ring-yellow">
                      <Phone aria-hidden className="size-4" /> Call
                    </a>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </BottomSheet>
  );
}

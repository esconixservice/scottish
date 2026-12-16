"use client";

import { motion, type Variants } from "framer-motion";
import { ArrowRight, MessageCircle, Phone } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useLayoutEffect } from "react";
import { InstagramIcon } from "@/components/icons/InstagramIcon";
import { EASE_OUT, revealGroup, revealItem } from "@/components/motion/Reveal";
import { useIntroDone } from "@/features/intro/intro-state";
import { usePublicSettings, useUnitsSummary } from "@/hooks/use-live-data";
import { instagramLink, telLink, whatsappLink } from "@/lib/brand";
import { MembershipCard } from "./MembershipCard";
import { OffersCard } from "./OffersCard";

const MotionLink = motion.create(Link);

/** Contact icons pop in with a little spring. */
const popItem: Variants = {
  hidden: { opacity: 0, scale: 0.6 },
  show: { opacity: 1, scale: 1, transition: { type: "spring", stiffness: 420, damping: 22 } },
};

/**
 * The public home page: exactly one screen, never scrolls. While it is on
 * screen it marks the site frame with data-home, which locks the frame to
 * 100dvh (globals.css). The mark comes off when the page unmounts or Next.js
 * keeps it alive hidden in the background, so other pages always scroll.
 *
 * Phones, top to bottom: header → Membership + Offers centred in the free
 * space (margin: auto, so they stay centred on any height and shrink when it
 * is tight) → Book Now in the thumb zone → availability → contact icons, with
 * the safe-area inset below. Desktop: games line and Book Now on the left,
 * the two cards on the right. Sizes scale with the viewport through clamp().
 *
 * Entrance: everything waits for the intro to get out of the way, then the
 * photo settles, the cards rise one by one, Book Now and the icons follow.
 * Each motion piece picks up "hidden"/"show" from this root.
 */
export function HomeScreen() {
  const ready = useIntroDone();
  useHomeScrollLock();
  return (
    <motion.div className="relative flex min-h-0 flex-1 flex-col" initial="hidden" animate={ready ? "show" : "hidden"}>
      <HallBackground />

      <div className="mx-auto flex min-h-0 w-full max-w-xl flex-1 flex-col px-4 lg:grid lg:max-w-6xl lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:gap-x-10 lg:px-6 lg:pt-2 lg:pb-4">
        <motion.div variants={revealGroup(0.14, 0.1)} className="my-auto flex min-h-0 flex-col gap-[clamp(0.6rem,1.6vh,1rem)] py-[clamp(0.5rem,1.6vh,1rem)] lg:col-start-2 lg:row-start-1 lg:my-0 lg:h-full lg:py-0">
          {/* Offers gets the taller card on phones: it carries a heading plus the rotating offer. */}
          <MembershipCard className="h-[clamp(12.5rem,28vh,16.5rem)] shrink lg:h-auto lg:flex-1" />
          <OffersCard className="h-[clamp(14rem,33vh,19rem)] shrink lg:h-auto lg:flex-1" />
        </motion.div>
        <BookNow />
      </div>

      <ContactRow />
    </motion.div>
  );
}

/** Locks the site frame to one screen while the home page shows; the effect cleanup lifts it. */
function useHomeScrollLock() {
  useLayoutEffect(() => {
    const frame = document.querySelector<HTMLElement>("[data-site-frame]");
    if (!frame) return;
    frame.dataset.home = "";
    return () => {
      delete frame.dataset.home;
    };
  }, []);
}

/** The hall photo behind everything (header included), darkened for legibility. */
function HallBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 bg-ink">
      {/* A slow push-in as the page opens. */}
      <motion.div className="absolute inset-0" variants={{ hidden: { scale: 1.1 }, show: { scale: 1, transition: { duration: 2.4, ease: EASE_OUT } } }}>
        <Image src="/hall-bg.webp" alt="" fill priority sizes="100vw" className="object-cover object-[50%_60%]" />
      </motion.div>
      {/* Phones: dark top for the header, lighter middle, dark bottom under the cards. */}
      <div className="absolute inset-0 bg-[linear-gradient(to_bottom,color-mix(in_srgb,var(--black)_80%,transparent),color-mix(in_srgb,var(--black)_45%,transparent)_45%,color-mix(in_srgb,var(--black)_90%,transparent))] lg:hidden" />
      {/* Desktop: darkest on the left behind the headline and CTA, lighter towards the centre. */}
      <div className="absolute inset-0 hidden bg-[linear-gradient(to_right,color-mix(in_srgb,var(--black)_88%,transparent)_0%,color-mix(in_srgb,var(--black)_62%,transparent)_38%,color-mix(in_srgb,var(--black)_30%,transparent)_62%,color-mix(in_srgb,var(--black)_55%,transparent)_100%)] lg:block" />
      <div className="absolute inset-x-0 top-0 hidden h-40 bg-[linear-gradient(to_bottom,color-mix(in_srgb,var(--black)_70%,transparent),transparent)] lg:block" />
      <div className="absolute inset-x-0 bottom-0 hidden h-32 bg-[linear-gradient(to_top,color-mix(in_srgb,var(--black)_80%,transparent),transparent)] lg:block" />
    </div>
  );
}

function BookNow() {
  const summary = useUnitsSummary().data;
  const free = summary ? Object.values(summary).reduce((sum, type) => sum + type.free, 0) : null;
  const total = summary ? Object.values(summary).reduce((sum, type) => sum + type.total, 0) : null;

  return (
    <motion.div variants={revealGroup(0.09, 0.3)} className="flex shrink-0 flex-col lg:col-start-1 lg:row-start-1 lg:justify-center lg:pr-4">
      {/* Phones: read by screen readers only. Desktop: the big games line above Book Now. */}
      <motion.h1 variants={revealItem} className="sr-only lg:not-sr-only lg:font-display lg:text-[clamp(1.25rem,2.6vw,2.6rem)] lg:leading-tight lg:font-semibold lg:tracking-[0.08em] lg:whitespace-nowrap lg:text-text lg:uppercase">
        Snooker <span className="text-yellow">•</span> Pool <span className="text-yellow">•</span> PS5
      </motion.h1>
      <motion.p variants={revealItem} className="mt-3 hidden max-w-md text-base text-text/75 lg:block">
        See what&apos;s free right now, pick a slot and you&apos;re in.
      </motion.p>

      <MotionLink
        href="/book"
        variants={revealItem}
        whileHover={{ scale: 1.03 }}
        whileTap={{ scale: 0.97 }}
        className="group relative isolate inline-flex h-[clamp(3.4rem,8.5vh,4.75rem)] w-full shrink-0 items-center justify-center gap-3 overflow-hidden rounded-full bg-yellow text-[clamp(1.1rem,2.8vh,1.4rem)] font-extrabold tracking-wide text-ink shadow-cta transition-[filter] outline-none hover:brightness-105 focus-visible:ring-2 focus-visible:ring-yellow focus-visible:ring-offset-2 focus-visible:ring-offset-ink lg:mt-8 lg:w-auto lg:max-w-sm lg:px-12"
      >
        {/* A soft glint that sweeps across every few seconds. */}
        <motion.span
          aria-hidden
          className="absolute inset-y-0 left-0 -z-10 w-1/3 -skew-x-12 bg-[linear-gradient(90deg,transparent,color-mix(in_srgb,var(--white)_55%,transparent),transparent)]"
          initial={{ x: "-150%" }}
          animate={{ x: "400%" }}
          transition={{ duration: 1.3, ease: "easeInOut", repeat: Infinity, repeatDelay: 3.5, delay: 1.6 }}
        />
        Book Now
        <ArrowRight aria-hidden className="size-[1.1em] transition-transform group-hover:translate-x-1" />
      </MotionLink>

      <motion.p variants={revealItem} className="mt-[clamp(0.35rem,1vh,0.6rem)] flex items-center justify-center gap-2 text-[clamp(0.72rem,1.7vh,0.875rem)] text-text/80 lg:mt-4 lg:justify-start [@media(max-height:560px)]:hidden">
        <span aria-hidden className="relative flex size-2">
          <span className="absolute inset-0 rounded-full bg-felt-bright motion-safe:animate-ping-soft" />
          <span className="relative size-2 rounded-full bg-felt-bright" />
        </span>
        {free === null ? "Checking tables…" : total === 0 ? "Tables coming soon" : `${free} of ${total} free right now`}
      </motion.p>
    </motion.div>
  );
}

/** Slim row of Call / WhatsApp / Instagram buttons from the admin's contact settings. */
function ContactRow() {
  const contact = usePublicSettings().data?.contact;
  const links = contact
    ? [
        { href: telLink(contact.phone), label: "Call us", Icon: Phone, external: false },
        { href: whatsappLink(contact.whatsapp || contact.phone, "Hi Scottish Club!"), label: "WhatsApp us", Icon: MessageCircle, external: true },
        { href: instagramLink(contact.instagram), label: "Scottish Club on Instagram", Icon: InstagramIcon, external: true },
      ].filter((link): link is typeof link & { href: string } => link.href !== null)
    : [];

  return (
    <motion.nav variants={revealGroup(0.07, 0.55)} aria-label="Contact" className="mx-auto flex w-full max-w-6xl shrink-0 items-center justify-center gap-3 px-4 pt-[clamp(0.4rem,1.2vh,0.75rem)] pb-[calc(env(safe-area-inset-bottom,0px)+clamp(0.5rem,1.4vh,0.9rem))] empty:pt-0 lg:justify-end lg:px-6">
      {links.map(({ href, label, Icon, external }) => (
        <motion.a
          key={label}
          variants={popItem}
          whileHover={{ y: -3 }}
          whileTap={{ scale: 0.92 }}
          href={href}
          aria-label={label}
          title={label}
          {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
          className="flex size-[clamp(2.25rem,5.4vh,2.6rem)] items-center justify-center rounded-full border border-text/20 bg-ink/50 text-text backdrop-blur-sm transition-colors outline-none hover:border-yellow hover:text-yellow focus-visible:ring-2 focus-visible:ring-yellow"
        >
          <Icon aria-hidden className="size-[45%]" />
        </motion.a>
      ))}
    </motion.nav>
  );
}

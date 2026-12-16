"use client";

import { motion } from "framer-motion";
import { Ticket } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BrandLogo } from "@/components/BrandLogo";
import { EASE_OUT } from "@/components/motion/Reveal";

const MotionLink = motion.create(Link);

/** Drops in once when the site first opens; the header stays mounted between pages. */
const dropIn = (delay: number) => ({
  initial: { opacity: 0, y: -12 },
  animate: { opacity: 1, y: 0 },
  transition: { duration: 0.6, ease: EASE_OUT, delay },
});

/**
 * One row: the logo on the left and the
 * "My Bookings" pill on the right. No navbar. Transparent over the hall photo
 * on the home page, a dark bar on the other pages.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const onHome = pathname === "/";
  const onMyBookings = pathname.startsWith("/my-bookings");

  return (
    <header
      className={`z-40 shrink-0 pt-[var(--safe-top)] ${onHome ? "relative" : "sticky top-0 border-b border-text/8 bg-ink/85 backdrop-blur-xl"}`}
    >
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 md:px-6 md:py-4">
        <MotionLink {...dropIn(0)} href="/" aria-label="Scottish Club home" className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-yellow">
          <BrandLogo priority className="w-[150px] md:w-[190px]" />
        </MotionLink>
        <MotionLink
          {...dropIn(0.12)}
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.96 }}
          href="/my-bookings"
          aria-current={onMyBookings ? "page" : undefined}
          className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border-[1.5px] border-yellow px-4 text-sm font-bold text-yellow transition-colors outline-none hover:bg-yellow hover:text-ink focus-visible:ring-2 focus-visible:ring-yellow focus-visible:ring-offset-2 focus-visible:ring-offset-ink aria-[current=page]:bg-yellow aria-[current=page]:text-ink md:h-11 md:px-5"
        >
          <Ticket aria-hidden className="size-4" />
          My Bookings
        </MotionLink>
      </div>
    </header>
  );
}

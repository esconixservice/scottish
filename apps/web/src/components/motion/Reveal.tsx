"use client";

import { type HTMLMotionProps, motion, type Variants } from "framer-motion";

/** The house easing: quick out, soft landing. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

/** A parent that reveals its motion children one after another. */
export const revealGroup = (stagger = 0.08, delay = 0): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren: stagger, delayChildren: delay } },
});

/** Fade up into place. People who ask for reduced motion get the fade only (MotionConfig in Providers). */
export const revealItem: Variants = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE_OUT } },
};

/** A bigger rise with a touch of scale, for the home page's glass cards. */
export const riseItem: Variants = {
  hidden: { opacity: 0, y: 32, scale: 0.96 },
  show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.7, ease: EASE_OUT } },
};

/** Endless gentle bob for decorative pieces. Give each piece its own duration so they drift apart. */
export const float = (distance = 6, duration = 4.5, delay = 0) => ({
  animate: { y: [0, -distance, 0] },
  transition: { duration, ease: "easeInOut" as const, repeat: Infinity, delay },
});

type RevealProps = HTMLMotionProps<"div"> & { delay?: number; as?: "div" | "section" | "header" | "li" };

/**
 * Fades its content up into place when it mounts. Never wrap anything that
 * holds a position: fixed element (a sheet, a bar): a transform, even a
 * passing one, pins it to this box instead of the screen.
 */
export function Reveal({ delay = 0, as = "div", ...props }: RevealProps) {
  const Tag = motion[as] as typeof motion.div;
  return <Tag initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, ease: EASE_OUT, delay }} {...props} />;
}

"use client";

import { formatShortDate, istParts, type PublicOfferDto, UNIT_TYPE_LABELS } from "@scottish/shared";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Clock } from "lucide-react";
import { useEffect, useState } from "react";
import { float, riseItem } from "@/components/motion/Reveal";
import { useOffers } from "@/hooks/use-live-data";
import { useNow } from "@/hooks/use-now";

const SLIDE_MS = 5000;
const SWIPE_PX = 50;

/**
 * Offers banner on the home page. Several offers rotate every 5 s (paused on
 * hover, focus and for reduced motion) and can be swiped; dots sit bottom
 * right. Offers past their last day drop out on their own, here as well as
 * on the server, so a page left open overnight stays right.
 */
export function OffersCard({ className = "" }: { className?: string }) {
  const offers = useOffers();
  const now = useNow(60_000);
  const today = now ? istParts(now).date : null;
  const list = (offers.data ?? []).filter((offer) => !offer.validTill || !today || offer.validTill >= today);
  const count = list.length;

  const [state, setState] = useState({ index: 0, direction: 1 });
  const [paused, setPaused] = useState(false);
  const reducedMotion = useReducedMotion();
  const index = count ? state.index % count : 0;

  const go = (next: number, direction: number) => setState({ index: (next + count) % count, direction });

  useEffect(() => {
    if (count < 2 || paused || reducedMotion) return;
    const timer = window.setInterval(() => setState((current) => ({ index: (current.index + 1) % count, direction: 1 })), SLIDE_MS);
    return () => window.clearInterval(timer);
  }, [count, paused, reducedMotion]);

  const offer = list[index];

  return (
    <motion.section
      variants={riseItem}
      whileHover={{ y: -4 }}
      aria-labelledby="offers-title"
      aria-roledescription={count > 1 ? "carousel" : undefined}
      className={`glass-card relative isolate flex min-h-0 flex-col overflow-hidden border border-felt shadow-[0_18px_40px_-20px_var(--black)] ${className}`}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {/* Heading like the Membership card's: a small label and a display line, fixed while the offers rotate below. */}
      <div className="shrink-0 px-[clamp(0.85rem,2.2vh,1.4rem)] pt-[clamp(0.85rem,2.2vh,1.4rem)]">
        <h2 id="offers-title" className="text-[clamp(0.66rem,1.5vh,0.78rem)] font-bold tracking-[0.28em] text-text/75">
          OFFERS
        </h2>
        <p className="mt-0.5 truncate font-display text-[clamp(1.1rem,min(3.1vh,5.4vw),1.7rem)] leading-tight font-semibold text-text">Deals running now</p>
      </div>
      <span aria-hidden className="absolute -right-16 -bottom-16 -z-10 size-48 rounded-full bg-felt/55 blur-3xl" />

      {offers.isPending ? (
        <div className="flex flex-1 flex-col justify-center gap-2 px-5 pb-5" aria-label="Loading offers">
          <span className="block h-8 w-44 rounded-full bg-text/10" />
          <span className="block h-4 w-32 rounded-full bg-text/10" />
        </div>
      ) : offers.isError || !offer ? (
        <div className="flex min-h-0 flex-1 items-center gap-4 px-[clamp(0.85rem,2.2vh,1.4rem)] pt-[clamp(0.3rem,0.9vh,0.5rem)] pb-[clamp(0.85rem,2.2vh,1.4rem)]">
          <div className="min-w-0 flex-1">
            <p className="text-[clamp(0.85rem,2vh,1rem)] font-semibold text-text">{offers.isError ? "Couldn't load offers" : "New offers soon"}</p>
            <p className="mt-1 text-[clamp(0.75rem,1.8vh,0.875rem)] text-text/70">Ask at the counter for today&apos;s deals.</p>
          </div>
          <BallCluster className="w-[34%] max-w-40" />
        </div>
      ) : (
        <AnimatePresence initial={false} custom={state.direction} mode="popLayout">
          <motion.div
            key={offer.id}
            role={count > 1 ? "group" : undefined}
            aria-roledescription={count > 1 ? "slide" : undefined}
            aria-label={count > 1 ? `${index + 1} of ${count}: ${offer.title}` : offer.title}
            className="flex min-h-0 w-full flex-1 touch-pan-y"
            custom={state.direction}
            variants={{
              enter: (direction: number) => ({ x: reducedMotion ? 0 : `${direction * 100}%`, opacity: 0 }),
              center: { x: 0, opacity: 1 },
              exit: (direction: number) => ({ x: reducedMotion ? 0 : `${direction * -100}%`, opacity: 0 }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: reducedMotion ? 0.15 : 0.45, ease: [0.22, 1, 0.36, 1] }}
            drag={count > 1 ? "x" : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.25}
            onDragEnd={(_, info) => {
              if (info.offset.x < -SWIPE_PX) go(index + 1, 1);
              else if (info.offset.x > SWIPE_PX) go(index - 1, -1);
            }}
          >
            <OfferSlide offer={offer} />
          </motion.div>
        </AnimatePresence>
      )}

      {count > 1 && (
        <div className="absolute right-[clamp(0.75rem,2vh,1.1rem)] bottom-[clamp(0.6rem,1.6vh,0.9rem)] z-10 flex items-center gap-1" role="group" aria-label="Choose an offer">
          {list.map((item, position) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Show offer ${position + 1}: ${item.title}`}
              aria-current={position === index ? "true" : undefined}
              onClick={() => go(position, position >= index ? 1 : -1)}
              className="flex size-6 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-yellow"
            >
              <span aria-hidden className={`block h-1.5 rounded-full transition-all duration-300 ${position === index ? "w-4 bg-yellow" : "w-1.5 bg-text/40"}`} />
            </button>
          ))}
        </div>
      )}
    </motion.section>
  );
}

function OfferSlide({ offer }: { offer: PublicOfferDto }) {
  const games = offer.games.length ? offer.games.map((game) => UNIT_TYPE_LABELS[game]).join(" • ") : "All games";
  // "Fri 15 Jan" → "15 Jan": the weekday adds nothing to an end date.
  const when = [offer.timeText, offer.validTill ? `till ${formatShortDate(offer.validTill).replace(/^\w+ /, "")}` : ""].filter(Boolean).join(" · ");

  return (
    <div className="flex min-h-0 w-full flex-1 items-stretch gap-3 px-[clamp(0.85rem,2.2vh,1.4rem)] pt-[clamp(0.3rem,0.9vh,0.5rem)] pb-[clamp(1.6rem,3.6vh,2.1rem)]">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col justify-center">
        {offer.tag && (
          <span className="inline-flex max-w-full self-start truncate rounded-full border border-felt-bright/60 bg-felt/30 px-2.5 py-0.5 text-[clamp(0.6rem,1.4vh,0.7rem)] font-bold tracking-[0.16em] text-text uppercase">
            {offer.tag}
          </span>
        )}
        <p className="mt-[clamp(0.25rem,0.9vh,0.5rem)] flex flex-wrap items-baseline gap-x-2 leading-none">
          <span className="font-display text-[clamp(1.45rem,min(5.2vh,8.4vw),2.75rem)] font-bold tracking-tight whitespace-nowrap text-yellow uppercase">{offer.value}</span>
          {offer.valueLabel && <span className="font-display text-[clamp(1rem,min(3.2vh,5.4vw),1.7rem)] font-bold whitespace-nowrap text-text uppercase">{offer.valueLabel}</span>}
        </p>
        <p className="mt-[clamp(0.2rem,0.7vh,0.4rem)] truncate text-[clamp(0.72rem,1.8vh,0.875rem)] font-semibold text-text/90">{offer.title}</p>
        <p className="truncate text-[clamp(0.68rem,1.6vh,0.8rem)] text-text/65 [@media(max-height:700px)]:hidden">{games}</p>
        {when && (
          <span className="mt-[clamp(0.35rem,1.1vh,0.7rem)] inline-flex max-w-full items-center gap-1.5 self-start rounded-[0.9rem] bg-yellow px-3 py-1 [text-shadow:none] text-[clamp(0.66rem,1.6vh,0.78rem)] leading-tight font-bold text-ink">
            <Clock aria-hidden className="size-3.5 shrink-0" />
            <span className="line-clamp-2">{when}</span>
          </span>
        )}
      </div>
      {offer.imageUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- admin-provided image from any https host
        <img src={offer.imageUrl} alt="" draggable={false} className="w-[34%] max-w-40 shrink-0 self-center object-contain drop-shadow-[0_12px_20px_var(--black)]" />
      ) : (
        <BallCluster className="w-[34%] max-w-40" />
      )}
    </div>
  );
}

const BALL_SHINE =
  "after:absolute after:inset-0 after:rounded-full after:bg-[radial-gradient(circle_at_32%_28%,color-mix(in_srgb,var(--white)_70%,transparent),transparent_42%)] after:content-['']";

/** Red, black 8 and yellow balls drawn with CSS, used when an offer has no image. */
function BallCluster({ className = "" }: { className?: string }) {
  return (
    <div aria-hidden className={`relative shrink-0 self-center ${className}`}>
      <div className="relative aspect-square w-full">
        <motion.span {...float(5, 3.8)} className={`absolute top-[8%] left-[4%] size-[46%] rounded-full bg-ball-red shadow-[0_10px_18px_-6px_var(--black)] ${BALL_SHINE}`} />
        <motion.span {...float(4, 4.6, 0.4)} className={`absolute top-[34%] left-[38%] flex size-[56%] items-center justify-center rounded-full bg-ink shadow-[0_12px_22px_-6px_var(--black)] ring-1 ring-text/15 ${BALL_SHINE}`}>
          <span className="flex size-[44%] items-center justify-center rounded-full bg-white font-sans text-[clamp(0.7rem,2.2vh,1.1rem)] font-black text-ink">8</span>
        </motion.span>
        <motion.span {...float(6, 3.4, 0.9)} className={`absolute top-[2%] left-[52%] size-[38%] rounded-full bg-yellow shadow-[0_10px_18px_-6px_var(--black)] ${BALL_SHINE}`} />
      </div>
    </div>
  );
}

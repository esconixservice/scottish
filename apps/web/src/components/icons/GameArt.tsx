import type { UnitType } from "@scottish/shared";
import Image from "next/image";

/** Photo icons for each game, cut from product shots: a red snooker ball, the 8-ball, a PS5 controller. */
const ART: Record<UnitType, { src: string; padding: string }> = {
  snooker: { src: "/images/games/snooker.webp", padding: "p-[14%]" },
  pool: { src: "/images/games/pool.webp", padding: "p-[14%]" },
  // The controller is wide: less padding so it reads at small sizes.
  ps5: { src: "/images/games/ps5.webp", padding: "p-[6%]" },
};

/**
 * A game's photo icon on a black rounded tile (pure black, to match the photos' backgrounds).
 * Size it with `className` (size-12 …); decorative, so it has no alt text.
 */
export function GameArt({ type, className = "size-12" }: { type: UnitType; className?: string }) {
  const art = ART[type];
  return (
    <span aria-hidden className={`relative block shrink-0 overflow-hidden rounded-2xl border border-text/15 bg-[#000] ${className}`}>
      <span className={`absolute inset-0 ${art.padding}`}>
        <span className="relative block size-full">
          <Image src={art.src} alt="" fill sizes="64px" className="object-contain" />
        </span>
      </span>
    </span>
  );
}

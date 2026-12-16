"use client";

import { formatHour, formatInr, type GameDto, type UnitType } from "@scottish/shared";
import { ArrowRight, CalendarX2, WifiOff } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { GameIcon } from "@/components/icons/GameIcon";
import { Reveal } from "@/components/motion/Reveal";
import { PillButton } from "@/components/PillButton";
import { BackLink } from "@/components/site/BackLink";
import { Shimmer, StateMessage } from "@/components/StateMessage";
import { useGames, usePublicSettings } from "@/hooks/use-live-data";

/**
 * Built-in look for each game when the admin hasn't uploaded a card photo:
 * a photo plus a tint (felt green for the tables, a blue/purple glow for PS5).
 * The tint alone is the fallback while the photo loads or if it fails.
 */
const GAME_LOOK: Record<UnitType, { photo: string; position: string; tint: string }> = {
  snooker: {
    photo: "/hall-bg.webp",
    position: "object-[50%_70%]",
    tint: "bg-[linear-gradient(100deg,color-mix(in_srgb,var(--felt-green-dark)_92%,var(--black))_0%,color-mix(in_srgb,var(--felt-green-dark)_70%,transparent)_45%,color-mix(in_srgb,var(--black)_25%,transparent)_100%)]",
  },
  pool: {
    photo: "/images/pool.jpeg",
    position: "object-[75%_60%]",
    tint: "bg-[linear-gradient(100deg,color-mix(in_srgb,var(--felt-green-dark)_92%,var(--black))_0%,color-mix(in_srgb,var(--felt-green)_55%,transparent)_45%,color-mix(in_srgb,var(--black)_30%,transparent)_100%)]",
  },
  ps5: {
    photo: "/images/ps5.jpeg",
    position: "object-[80%_50%]",
    tint: "bg-[radial-gradient(80%_120%_at_100%_0%,color-mix(in_srgb,var(--chalk-blue)_45%,transparent),transparent_60%),radial-gradient(70%_110%_at_85%_100%,color-mix(in_srgb,var(--led-purple)_45%,transparent),transparent_65%),linear-gradient(100deg,var(--black)_0%,color-mix(in_srgb,var(--black)_80%,transparent)_45%,color-mix(in_srgb,var(--black)_35%,transparent)_100%)]",
  },
};

const plural = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

/** /book: "What are you playing?" One card per bookable game, each opening /book/[game]. */
export function GameSelectScreen() {
  const games = useGames();
  const settings = usePublicSettings();

  return (
    <div className="mx-auto w-full max-w-6xl px-4 pt-6 pb-[calc(var(--safe-bottom)+4rem)] md:px-6 md:pt-10">
      <Reveal as="header" className="max-w-xl">
        <BackLink href="/" label="Home" />
        <p className="mt-4 flex items-center gap-2 text-xs font-bold tracking-[0.22em] text-felt-bright uppercase">
          <span aria-hidden className="h-px w-6 bg-felt-bright" />
          Book a slot
        </p>
        <h1 className="mt-3 font-display text-3xl leading-[1.1] font-semibold text-text md:text-5xl">What are you playing?</h1>
        <p className="mt-2 text-[15px] text-muted">
          {settings.data ? `Open ${formatHour(settings.data.openHour)} to ${formatHour(settings.data.closeHour)}` : " "}
        </p>
      </Reveal>

      <div className="mt-7 md:mt-10">
        {games.isError ? (
          <StateMessage
            tone="error"
            icon={WifiOff}
            title="Can't load games"
            description="We couldn't reach the club. Check your connection and try again."
            action={
              <PillButton variant="ghost" onClick={() => void games.refetch()}>
                Try again
              </PillButton>
            }
          />
        ) : games.isPending ? (
          <div role="status" aria-label="Loading games" className="grid gap-4 md:grid-cols-3 md:gap-5">
            {[0, 1, 2].map((index) => (
              <Shimmer key={index} className="h-[140px] rounded-card md:h-[320px]" />
            ))}
          </div>
        ) : games.data.length === 0 ? (
          <StateMessage icon={CalendarX2} title="Nothing to book yet" description="The club hasn't opened any tables for online booking. Check back soon." />
        ) : (
          <ul className="grid gap-4 md:grid-cols-3 md:gap-5">
            {games.data.map((game, index) => (
              <Reveal as="li" key={game.slug} delay={0.06 + index * 0.07}>
                <GameCard game={game} />
              </Reveal>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function GameCard({ game }: { game: GameDto }) {
  const look = GAME_LOOK[game.slug];
  const allBusy = game.freeNowCount === 0;
  return (
    <Link
      href={`/book/${game.slug}`}
      className="group relative isolate flex h-[140px] overflow-hidden rounded-card border border-text/10 bg-ink shadow-card transition-[transform,border-color,box-shadow] duration-300 outline-none hover:-translate-y-1 hover:border-felt-bright/70 hover:shadow-glow focus-visible:-translate-y-1 focus-visible:border-felt-bright focus-visible:shadow-glow active:translate-y-0 md:h-[320px]"
    >
      {/* Photo: the admin's, or the built-in one. */}
      <div aria-hidden className="absolute inset-0 -z-10 transition-transform duration-500 group-hover:scale-105">
        {game.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- admin photo from any host
          <img src={game.imageUrl} alt="" className="size-full object-cover" />
        ) : (
          <Image src={look.photo} alt="" fill sizes="(min-width: 768px) 33vw, 100vw" className={`object-cover ${look.position}`} />
        )}
      </div>
      <div aria-hidden className={`absolute inset-0 -z-10 ${look.tint}`} />
      {/* Desktop: darker at the bottom where the text sits. */}
      <div aria-hidden className="absolute inset-0 -z-10 hidden bg-[linear-gradient(to_top,color-mix(in_srgb,var(--black)_85%,transparent),transparent_65%)] md:block" />

      <div className="flex w-full items-center gap-4 p-4 md:flex-col md:items-start md:justify-between md:p-6">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-text/15 bg-ink/45 text-text backdrop-blur-sm md:size-14">
          <GameIcon type={game.slug} aria-hidden className="size-6 md:size-7" />
        </span>

        <div className="min-w-0 flex-1 [text-shadow:0_1px_3px_var(--black)] md:w-full md:flex-none">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="font-display text-2xl leading-tight font-semibold text-text md:text-3xl">{game.name}</h2>
            <p className="shrink-0 text-sm font-bold text-yellow tabular-nums md:text-base">
              {game.ratePerHour === null ? "Rate at counter" : `${formatInr(game.ratePerHour)}/hr`}
            </p>
          </div>
          <p className={`mt-1.5 flex items-center gap-2 text-[13px] md:text-sm ${allBusy ? "text-muted" : "text-text/85"}`}>
            <span aria-hidden className={`size-2 shrink-0 rounded-full ${allBusy ? "bg-muted" : "bg-felt-bright"}`} />
            {allBusy ? "All busy now · book later" : `${plural(game.unitCount, game.unitNoun)} · ${game.freeNowCount} free now`}
          </p>
          <p className="mt-4 hidden items-center gap-2 text-sm font-bold text-text md:flex">
            Choose a {game.unitNoun}
            <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-1" />
          </p>
        </div>

        <ArrowRight aria-hidden className="size-5 shrink-0 text-text/70 transition-transform group-hover:translate-x-1 md:hidden" />
      </div>
    </Link>
  );
}

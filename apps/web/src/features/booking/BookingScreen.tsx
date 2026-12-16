"use client";

import {
  BOOKING_DURATIONS,
  bookableDates,
  bookingPrice,
  DEFAULT_BOOKING_DURATION,
  formatBusinessDate,
  formatDuration,
  formatHour,
  formatInr,
  formatSlotRange,
  type IsoDate,
  type SlotDto,
  UNIT_NOUNS,
  UNIT_TYPE_LABELS,
  type UnitType,
} from "@scottish/shared";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, CalendarX2, Clock, WifiOff, Wrench } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import { BottomSheet } from "@/components/BottomSheet";
import { GameIcon } from "@/components/icons/GameIcon";
import { Reveal } from "@/components/motion/Reveal";
import { BackLink } from "@/components/site/BackLink";
import { PillButton } from "@/components/PillButton";
import { Shimmer, StateMessage } from "@/components/StateMessage";
import { useAvailability, useGames, usePublicSettings } from "@/hooks/use-live-data";
import { useMediaQuery } from "@/hooks/use-media-query";
import { useNow } from "@/hooks/use-now";
import { useCustomerProfile } from "@/lib/customer-profile";
import { BookingForm, type SlotSelection } from "./BookingForm";
import { DateTabs } from "./DateTabs";
import { DurationToggle, SlotGrid, SlotLegend } from "./SlotGrid";
import { UnitPicker } from "./UnitPicker";

const parseDuration = (value: string | null): number => {
  const duration = Number(value);
  return (BOOKING_DURATIONS as readonly number[]).includes(duration) ? duration : DEFAULT_BOOKING_DURATION;
};

/**
 * /book/[game]: table → day → length → time for one game, then name, phone
 * and (when on) payment. The table, day and length live in the URL
 * (?unit=&date=&duration=) so a refresh or Back keeps them.
 */
export function BookingScreen({ game }: { game: UnitType }) {
  const router = useRouter();
  const params = useSearchParams();
  const settings = usePublicSettings();
  const games = useGames();
  const profile = useCustomerProfile();
  const now = useNow(30_000);
  const desktop = useMediaQuery("(min-width: 1024px)");

  const [pickedDate, setPickedDate] = useState<IsoDate | null>(params.get("date"));
  const [pickedUnitId, setPickedUnitId] = useState<string | null>(params.get("unit"));
  const [durationHours, setDurationHours] = useState<number>(() => parseDuration(params.get("duration")));
  const [selection, setSelection] = useState<SlotSelection | null>(null);
  /** Phones pick a slot, then open the form from the bottom bar; desktop opens it straight away. */
  const [sheetOpen, setSheetOpen] = useState(false);

  const dates = settings.data && now ? bookableDates(now, settings.data, settings.data.bookingWindowDays) : null;
  const today = dates?.[0] ?? null;
  const date = pickedDate && dates?.includes(pickedDate) ? pickedDate : today;
  const availability = useAvailability(game, date);
  const rate = settings.data?.hourlyRates[game] ?? null;
  const label = UNIT_TYPE_LABELS[game];

  const units = availability.data?.units ?? [];
  const active =
    units.find((entry) => entry.unit.id === pickedUnitId) ?? units.find((entry) => entry.unit.status !== "maintenance") ?? units[0];

  // A game the club has switched off (no active units) has nothing to book: back to the picker.
  const inactive = games.data !== undefined && !games.data.some((entry) => entry.slug === game);
  useEffect(() => {
    if (inactive) router.replace("/book");
  }, [inactive, router]);

  // Mirror the choices into the URL, without adding history entries.
  const unitId = active?.unit.id ?? null;
  useEffect(() => {
    if (!unitId || !date) return;
    const query = new URLSearchParams({ unit: unitId, date, duration: String(durationHours) }).toString();
    if (query !== window.location.search.slice(1)) router.replace(`/book/${game}?${query}`, { scroll: false });
  }, [unitId, date, durationHours, game, router]);

  const clearSelection = () => {
    setSelection(null);
    setSheetOpen(false);
  };

  const selectSlot = (slot: SlotDto) => {
    if (!active || !date || !today) return;
    setSheetOpen(desktop);
    setSelection({
      unitId: active.unit.id,
      unitName: active.unit.name,
      businessDate: date,
      startHour: slot.startHour,
      durationHours,
      dateLabel: formatBusinessDate(date, today),
      timeLabel: formatSlotRange(slot.startHour, durationHours),
    });
  };

  const loading = !dates || availability.isPending;
  const failed = settings.isError || availability.isError;

  return (
    <div className={`mx-auto w-full max-w-6xl px-4 pt-6 md:px-6 md:pt-10 ${selection ? "pb-[calc(var(--safe-bottom)+7.5rem)] lg:pb-16" : "pb-[calc(var(--safe-bottom)+4rem)]"}`}>
      {/* One line: back to the games, the game, its rate. */}
      <Reveal as="header" className="flex items-center gap-3 md:gap-4">
        <BackLink href="/book" label="Change game" iconOnly />
        <h1 className="flex min-w-0 items-center gap-3 font-display text-[1.7rem] leading-tight font-semibold text-text md:text-5xl">
          <GameIcon type={game} aria-hidden className="hidden size-10 shrink-0 text-felt-bright md:block" />
          <span className="truncate">Book {label}</span>
        </h1>
        <span className="ml-auto shrink-0 rounded-full border border-yellow/40 bg-yellow/10 px-3 py-1 text-sm font-bold text-yellow tabular-nums md:ml-2">
          {rate === null ? "Rate at counter" : `${formatInr(rate)}/hr`}
        </span>
      </Reveal>

      <Reveal delay={0.16} className="mt-5 md:mt-8">
        {failed ? (
          <StateMessage
            tone="error"
            icon={WifiOff}
            title="Can't load slots"
            description="We couldn't reach the club. Check your connection and try again."
            action={
              <PillButton
                variant="ghost"
                onClick={() => {
                  void settings.refetch();
                  void availability.refetch();
                }}
              >
                Try again
              </PillButton>
            }
          />
        ) : loading ? (
          <LoadingState />
        ) : units.length === 0 || !active || !date || !today || !dates || !settings.data ? (
          <StateMessage
            icon={CalendarX2}
            title={`No ${label} ${UNIT_NOUNS[game]}s yet`}
            description="The club hasn't opened any for booking. Try another game or check back soon."
            action={<PillLinkBack />}
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(280px,0.9fr)_minmax(0,1.6fr)] lg:items-start">
            <div className="space-y-4 md:space-y-6 lg:sticky lg:top-6">
              <Step title={`Choose a ${UNIT_NOUNS[game]}`}>
                <UnitPicker
                  type={game}
                  units={units}
                  selectedId={active.unit.id}
                  isToday={date === today}
                  onSelect={(nextUnitId) => {
                    setPickedUnitId(nextUnitId);
                    clearSelection();
                  }}
                />
              </Step>
              <Step title="Choose a day">
                <DateTabs
                  dates={dates}
                  today={today}
                  selected={date}
                  onSelect={(next) => {
                    setPickedDate(next);
                    clearSelection();
                  }}
                />
              </Step>
              <Step title="How long?">
                <DurationToggle
                  value={durationHours}
                  ratePerHour={rate}
                  onChange={(next) => {
                    setDurationHours(next);
                    clearSelection();
                  }}
                />
              </Step>
            </div>

            <section aria-label={`Times for ${active.unit.name}`} className="rounded-card border border-text/8 bg-surface p-4 md:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-xl font-semibold text-text md:text-2xl">
                  <span className="sr-only">Pick a time for </span>
                  {active.unit.name}
                </h2>
                <SlotLegend />
              </div>
              {active.unit.status === "maintenance" ? (
                <StateMessage
                  compact
                  icon={Wrench}
                  title="Under maintenance"
                  description={`${active.unit.name} is being serviced. Pick another ${UNIT_NOUNS[game]}.`}
                />
              ) : active.slots.every((slot) => slot.state !== "available") ? (
                <>
                  <SlotGrid key={`${active.unit.id}-${date}`} slots={active.slots} durationHours={durationHours} openHour={settings.data.openHour} selectedHour={null} onSelect={selectSlot} />
                  <p className="mt-4 flex items-center justify-center gap-2 text-sm text-muted">
                    <Clock aria-hidden className="size-4" />
                    Fully booked. Try another {UNIT_NOUNS[game]} or day.
                  </p>
                </>
              ) : (
                <SlotGrid
                  key={`${active.unit.id}-${date}`}
                  slots={active.slots}
                  durationHours={durationHours}
                  openHour={settings.data.openHour}
                  selectedHour={selection?.unitId === active.unit.id && selection.businessDate === date ? selection.startHour : null}
                  onSelect={selectSlot}
                />
              )}
            </section>
          </div>
        )}
      </Reveal>

      <AnimatePresence>
        {selection && !sheetOpen && (
          <SelectionBar
            summary={`${selection.unitName} · ${selection.dateLabel} ${formatHour(selection.startHour)} · ${formatDuration(selection.durationHours)}`}
            price={bookingPrice(rate, selection.durationHours)}
            onContinue={() => setSheetOpen(true)}
          />
        )}
      </AnimatePresence>

      <BottomSheet
        open={selection !== null && sheetOpen}
        onClose={() => setSheetOpen(false)}
        title={settings.data?.onlinePaymentEnabled ? "Pay & confirm" : "Request booking"}
        description={
          settings.data?.onlinePaymentEnabled
            ? "Pay online and your table is confirmed instantly."
            : "We'll call you to confirm. Pay at the club."
        }
      >
        {selection && (
          <BookingForm
            key={`${selection.unitId}-${selection.businessDate}-${selection.startHour}-${selection.durationHours}`}
            selection={selection}
            profile={profile}
            ratePerHour={rate}
            payOnline={settings.data?.onlinePaymentEnabled ?? false}
            onPickAnother={clearSelection}
            onDone={(booking) => router.push(`/book/success?id=${encodeURIComponent(booking.id)}`)}
          />
        )}
      </BottomSheet>

    </div>
  );
}

/** Phones: what's picked and a Continue button, pinned to the bottom once a slot is chosen. */
function SelectionBar({ summary, price, onContinue }: { summary: string; price: number | null; onContinue: () => void }) {
  return (
    <motion.div
      initial={{ y: "110%" }}
      animate={{ y: 0 }}
      exit={{ y: "110%" }}
      transition={{ type: "spring", stiffness: 420, damping: 38 }}
      className="fixed inset-x-0 bottom-0 z-50 border-t border-text/10 bg-ink/90 px-4 pt-3 pb-[calc(var(--safe-bottom)+12px)] shadow-bar backdrop-blur-xl lg:hidden"
    >
      <div className="mx-auto flex max-w-xl items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-text">{summary}</p>
          <p className="text-xs font-bold text-yellow tabular-nums">{price === null ? "Pay at counter" : formatInr(price)}</p>
        </div>
        <button
          type="button"
          onClick={onContinue}
          className="inline-flex h-12 shrink-0 items-center gap-2 rounded-full bg-yellow px-5 text-sm font-extrabold text-ink shadow-cta outline-none focus-visible:ring-2 focus-visible:ring-yellow focus-visible:ring-offset-2 focus-visible:ring-offset-ink active:scale-[0.97]"
        >
          Continue
          <ArrowRight aria-hidden className="size-4" />
        </button>
      </div>
    </motion.div>
  );
}

function PillLinkBack() {
  return (
    <Link
      href="/book"
      className="inline-flex h-11 items-center gap-2 rounded-full border border-text/20 px-5 text-sm font-bold text-text outline-none hover:border-text/40 focus-visible:ring-2 focus-visible:ring-felt-bright"
    >
      <ArrowLeft aria-hidden className="size-4" />
      Choose another game
    </Link>
  );
}

/** One step of the form. The title is for screen readers only: the controls speak for themselves on screen. */
function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title}>
      {children}
    </div>
  );
}

function LoadingState() {
  return (
    <div role="status" aria-label="Loading slots" className="grid gap-6 lg:grid-cols-[minmax(280px,0.9fr)_minmax(0,1.6fr)]">
      <div className="space-y-4">
        <div className="flex gap-2.5">
          {[0, 1].map((index) => (
            <Shimmer key={index} className="h-20 flex-1 rounded-card-sm" />
          ))}
        </div>
        <Shimmer className="h-14 rounded-2xl" />
        <Shimmer className="h-14 rounded-2xl" />
      </div>
      <Shimmer className="h-96 rounded-card" />
    </div>
  );
}

"use client";

import {
  bookableDates,
  DEFAULT_BOOKING_DURATION,
  formatBusinessDate,
  formatHour,
  formatInr,
  formatSlotRange,
  type IsoDate,
  isUnitType,
  type SlotDto,
  UNIT_NOUNS,
  UNIT_TYPE_LABELS,
  UNIT_TYPES,
  type UnitType,
} from "@scottish/shared";
import { motion } from "framer-motion";
import { Reveal } from "@/components/motion/Reveal";
import { CalendarX2, Clock, WifiOff, Wrench } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { type ReactNode, useState } from "react";
import { BottomSheet } from "@/components/BottomSheet";
import { GameIcon } from "@/components/icons/GameIcon";
import { PillButton } from "@/components/PillButton";
import { Shimmer, StateMessage } from "@/components/StateMessage";
import { useAvailability, usePublicSettings } from "@/hooks/use-live-data";
import { useNow } from "@/hooks/use-now";
import { useCustomerProfile } from "@/lib/customer-profile";
import { BookingForm, type SlotSelection } from "./BookingForm";
import { DateTabs } from "./DateTabs";
import { DurationToggle, SlotGrid, SlotLegend } from "./SlotGrid";
import { UnitPicker } from "./UnitPicker";

/** /book: game → table → day → length → time, then name, phone and (when on) payment. */
export function BookingScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const queryGame = params.get("game");
  const game: UnitType = isUnitType(queryGame) ? queryGame : "snooker";
  const settings = usePublicSettings();
  const profile = useCustomerProfile();
  const now = useNow(30_000);

  const [pickedDate, setPickedDate] = useState<IsoDate | null>(null);
  const [pickedUnitId, setPickedUnitId] = useState<string | null>(params.get("unit"));
  const [selection, setSelection] = useState<SlotSelection | null>(null);
  const [durationHours, setDurationHours] = useState<number>(DEFAULT_BOOKING_DURATION);

  const dates = settings.data && now ? bookableDates(now, settings.data, settings.data.bookingWindowDays) : null;
  const today = dates?.[0] ?? null;
  const date = pickedDate && dates?.includes(pickedDate) ? pickedDate : today;
  const availability = useAvailability(game, date);
  const rate = settings.data?.hourlyRates[game] ?? null;

  const units = availability.data?.units ?? [];
  const active =
    units.find((entry) => entry.unit.id === pickedUnitId) ?? units.find((entry) => entry.unit.status !== "maintenance") ?? units[0];

  const switchGame = (next: UnitType) => {
    setPickedUnitId(null);
    setSelection(null);
    router.replace(`/book?game=${next}`, { scroll: false });
  };

  const selectSlot = (slot: SlotDto) => {
    if (!active || !date || !today) return;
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
    <div className="mx-auto max-w-6xl px-4 pt-6 pb-[calc(var(--safe-bottom)+4rem)] md:px-6 md:pt-10">
      <Reveal as="header" className="max-w-xl">
        <p className="flex items-center gap-2 text-xs font-bold tracking-[0.22em] text-felt-bright uppercase">
          <span aria-hidden className="h-px w-6 bg-felt-bright" />
          Book a slot
        </p>
        <h1 className="mt-3 font-display text-3xl leading-[1.1] font-semibold text-text md:text-5xl">Grab your table</h1>
        <p className="mt-2 text-[15px] text-muted">
          {settings.data
            ? `Open ${formatHour(settings.data.openHour)} to ${formatHour(settings.data.closeHour)}. 30 minutes or a full hour.`
            : "Pick a game, a table and a time."}
        </p>
      </Reveal>

      <Reveal delay={0.08} role="tablist" aria-label="Game" className="no-scrollbar -mx-4 mt-6 flex gap-2 overflow-x-auto px-4 md:mx-0 md:px-0">
        {UNIT_TYPES.map((type) => {
          const selected = type === game;
          const typeRate = settings.data?.hourlyRates[type];
          return (
            <button
              key={type}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => switchGame(type)}
              className={`relative flex h-14 shrink-0 items-center gap-2.5 rounded-2xl px-4 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-felt-bright ${
                selected ? "text-text" : "border border-text/12 text-text/70 hover:text-text"
              }`}
            >
              {selected && <motion.span layoutId="book-game" aria-hidden className="absolute inset-0 rounded-2xl bg-felt" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              <GameIcon type={type} aria-hidden className="relative size-5" />
              <span className="relative leading-tight">
                <span className="block text-sm font-bold">{UNIT_TYPE_LABELS[type]}</span>
                <span className={`block text-[11px] tabular-nums ${selected ? "text-text/80" : "text-muted"}`}>
                  {typeof typeRate === "number" ? `${formatInr(typeRate)}/hr` : "Rate at counter"}
                </span>
              </span>
            </button>
          );
        })}
      </Reveal>

      <Reveal delay={0.16} className="mt-6">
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
            title={`No ${UNIT_TYPE_LABELS[game]} ${UNIT_NOUNS[game]}s yet`}
            description="The club hasn't opened any for booking. Try another game or check back soon."
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(280px,0.9fr)_minmax(0,1.6fr)] lg:items-start">
            <div className="space-y-6 lg:sticky lg:top-24">
              <Step number={1} title={`Choose a ${UNIT_NOUNS[game]}`}>
                <UnitPicker
                  type={game}
                  units={units}
                  selectedId={active.unit.id}
                  isToday={date === today}
                  onSelect={(unitId) => {
                    setPickedUnitId(unitId);
                    setSelection(null);
                  }}
                />
              </Step>
              <Step number={2} title="Choose a day">
                <DateTabs
                  dates={dates}
                  today={today}
                  selected={date}
                  onSelect={(next) => {
                    setPickedDate(next);
                    setSelection(null);
                  }}
                />
              </Step>
              <Step number={3} title="How long?">
                <DurationToggle
                  value={durationHours}
                  ratePerHour={rate}
                  onChange={(next) => {
                    setDurationHours(next);
                    setSelection(null);
                  }}
                />
              </Step>
            </div>

            <section aria-label={`Times for ${active.unit.name}`} className="rounded-card border border-text/8 bg-surface p-4 md:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold tracking-[0.18em] text-muted uppercase">Step 4 · Pick a time</p>
                  <h2 className="mt-1 font-display text-2xl font-semibold text-text">{active.unit.name}</h2>
                </div>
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

      <BottomSheet
        open={selection !== null}
        onClose={() => setSelection(null)}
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
            onPickAnother={() => setSelection(null)}
            onDone={(booking) => router.push(`/book/success?id=${encodeURIComponent(booking.id)}`)}
          />
        )}
      </BottomSheet>

    </div>
  );
}

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <div>
      <p className="mb-3 flex items-center gap-2 text-[11px] font-bold tracking-[0.18em] text-muted uppercase">
        <span className="grid size-5 place-items-center rounded-full bg-felt/20 text-[10px] text-felt-bright">{number}</span>
        {title}
      </p>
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

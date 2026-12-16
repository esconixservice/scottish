"use client";

import {
  BOOKING_DURATIONS,
  bookingPrice,
  coveredStartHours,
  formatDuration,
  formatHour,
  formatInr,
  formatSlotRange,
  SLOT_STEP_HOURS,
  type SlotDto,
  type SlotState,
} from "@scottish/shared";
import { motion } from "framer-motion";

const STATE_LABEL: Record<SlotState, string> = {
  available: "available",
  pending: "on hold",
  booked: "booked",
  busy: "unavailable",
  maintenance: "under maintenance",
  past: "already started",
};

const CAPTION: Partial<Record<SlotState, string>> = {
  pending: "Held",
  booked: "Booked",
  busy: "In play",
  maintenance: "Repair",
};

function slotClasses(state: SlotState, selected: boolean): string {
  if (selected) return "border-yellow bg-yellow text-ink shadow-cta";
  switch (state) {
    case "available":
      return "border-felt/60 bg-felt/10 text-text hover:border-felt-bright hover:bg-felt/20";
    case "pending":
      return "border-dashed border-text/25 text-muted";
    case "past":
      // Hidden on phones to keep the grid short; greyed out on larger screens.
      return "border-text/5 text-text/20 max-md:hidden";
    default:
      return "border-text/8 bg-text/4 text-text/30";
  }
}

/**
 * True when a booking of `durationHours` can start at `slot`: every 30-minute
 * cell it covers exists in this session and is available.
 */
export function canStartAt(slots: readonly SlotDto[], slot: SlotDto, durationHours: number): boolean {
  const byHour = new Map(slots.map((entry) => [entry.startHour, entry.state]));
  return coveredStartHours(slot.startHour, durationHours).every((hour) => byHour.get(hour) === "available");
}

interface SlotGridProps {
  slots: SlotDto[];
  /** Length of the booking being picked (0.5 or 1 hour). */
  durationHours: number;
  /** Opening hour, to split after-midnight slots into their own group. */
  openHour: number;
  selectedHour: number | null;
  onSelect: (slot: SlotDto) => void;
}

export function SlotGrid({ slots, durationHours, openHour, selectedHour, onSelect }: SlotGridProps) {
  const day = slots.filter((slot) => slot.startHour >= openHour);
  const late = slots.filter((slot) => slot.startHour < openHour);
  const selectedCells = selectedHour === null ? [] : coveredStartHours(selectedHour, durationHours);

  if (slots.length === 0) {
    return <p className="py-8 text-center text-sm text-muted">No slots on this day.</p>;
  }

  const allPast = slots.every((slot) => slot.state === "past");
  const groupPast = (group: SlotDto[]) => group.length > 0 && group.every((slot) => slot.state === "past");

  const renderGroup = (group: SlotDto[], offset: number) => (
    <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 xl:grid-cols-8">
      {group.map((slot, index) => {
        const selected = selectedCells.includes(slot.startHour);
        // Free on its own, but the next half hour is taken or past closing: only 30 min fits here.
        const tooShort = slot.state === "available" && !canStartAt(slots, slot, durationHours);
        const caption = tooShort ? "30 min" : CAPTION[slot.state];
        return (
          <motion.button
            key={slot.startHour}
            type="button"
            disabled={slot.state !== "available" || tooShort}
            aria-pressed={selected}
            aria-label={`${formatSlotRange(slot.startHour, durationHours)}, ${tooShort ? `only ${formatDuration(SLOT_STEP_HOURS)} free` : STATE_LABEL[slot.state]}`}
            onClick={() => onSelect(slot)}
            initial={{ opacity: 0, scale: 0.94 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: Math.min((offset + index) * 0.012, 0.4), duration: 0.25 }}
            className={`relative flex h-14 flex-col items-center justify-center rounded-xl border text-[13px] font-bold tracking-tight whitespace-nowrap tabular-nums sm:text-sm sm:tracking-normal transition-[background-color,border-color,transform] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-felt-bright active:scale-95 disabled:cursor-not-allowed disabled:active:scale-100 ${
              tooShort && !selected ? "border-text/15 text-text/40" : slotClasses(slot.state, selected)
            }`}
          >
            <span className={slot.state === "booked" ? "line-through decoration-text/30" : undefined}>{formatHour(slot.startHour)}</span>
            {caption && <span className="text-[9px] font-semibold tracking-wider uppercase opacity-80">{caption}</span>}
          </motion.button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-5">
      {allPast && <p className="py-8 text-center text-sm text-muted md:hidden">Nothing left today. Pick another day.</p>}
      <div className={groupPast(day) ? "max-md:hidden" : undefined}>{renderGroup(day, 0)}</div>
      {late.length > 0 && (
        <div className={groupPast(late) ? "max-md:hidden" : undefined}>
          <p className="mb-2 flex items-center gap-2 text-[10px] font-bold tracking-[0.22em] text-muted uppercase">
            <span aria-hidden className="h-px flex-1 bg-text/10" />
            After midnight
            <span aria-hidden className="h-px flex-1 bg-text/10" />
          </p>
          {renderGroup(late, day.length)}
        </div>
      )}
    </div>
  );
}

/** 30 min / 1 hr segmented control, with the price of each when a rate is set. */
export function DurationToggle({
  value,
  onChange,
  ratePerHour,
}: {
  value: number;
  onChange: (durationHours: number) => void;
  ratePerHour: number | null;
}) {
  return (
    <div role="radiogroup" aria-label="Booking length" className="grid grid-cols-2 gap-1 rounded-2xl border border-text/10 bg-ink/60 p-1">
      {BOOKING_DURATIONS.map((duration) => {
        const active = duration === value;
        const price = bookingPrice(ratePerHour, duration);
        return (
          <button
            key={duration}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(duration)}
            className={`relative flex flex-col items-center rounded-xl px-4 py-2 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-felt-bright ${
              active ? "text-text" : "text-text/70 hover:text-text"
            }`}
          >
            {active && <motion.span layoutId="duration-toggle" aria-hidden className="absolute inset-0 rounded-xl bg-felt" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
            <span className="relative text-sm font-bold">{formatDuration(duration)}</span>
            {price !== null && <span className={`relative text-xs tabular-nums ${active ? "text-text/85" : "text-muted"}`}>{formatInr(price)}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function SlotLegend() {
  const items: { label: string; swatch: string }[] = [
    { label: "Open", swatch: "border border-felt/60 bg-felt/10" },
    { label: "Selected", swatch: "bg-yellow" },
    { label: "Held", swatch: "border border-dashed border-text/30" },
    { label: "Taken", swatch: "bg-text/10" },
  ];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1" aria-label="Slot legend">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
          <span aria-hidden className={`size-3 rounded-[4px] ${item.swatch}`} />
          {item.label}
        </li>
      ))}
    </ul>
  );
}

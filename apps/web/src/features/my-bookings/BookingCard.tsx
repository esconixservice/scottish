"use client";

import {
  BOOKING_STATUS_LABELS,
  type BookingDto,
  type BookingStatus,
  formatBusinessDate,
  formatDuration,
  formatInr,
  formatSlotRange,
  type IsoDate,
  UNIT_TYPE_LABELS,
} from "@scottish/shared";
import { motion } from "framer-motion";
import { Check, Timer } from "lucide-react";
import { GameIcon } from "@/components/icons/GameIcon";
import { formatCountdown } from "@/hooks/use-now";

const STATUS_STYLE: Record<BookingStatus, string> = {
  confirmed: "bg-felt text-text",
  pending: "border border-yellow/60 bg-ink text-yellow",
  awaiting_payment: "border border-text/25 text-text",
  rejected: "bg-danger/15 text-danger",
  cancelled: "bg-text/8 text-muted",
  expired: "bg-text/8 text-muted",
};

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] uppercase ${STATUS_STYLE[status]}`}>
      {status === "pending" && <span aria-hidden className="size-1.5 rounded-full bg-yellow motion-safe:animate-dot-pulse" />}
      {status === "confirmed" && <Check aria-hidden strokeWidth={3} className="size-3" />}
      {BOOKING_STATUS_LABELS[status]}
    </span>
  );
}

/** Payment state in the customer's words. */
export function paymentLabel(booking: BookingDto): string {
  switch (booking.payment?.status) {
    case "paid":
      return "Paid online";
    case "created":
      return booking.status === "awaiting_payment" ? "Payment in progress" : "Not paid";
    case "failed":
      return "Payment failed";
    case "refund_required":
      return "Refund due";
    default:
      return booking.source === "walk-in" ? "At the counter" : "Pay at the club";
  }
}

/** One line telling the customer what a status means for them. */
export function statusNote(booking: BookingDto): string | null {
  if (booking.payment?.status === "refund_required") {
    return "Your payment arrived after the slot was released. The club will refund it; call us if you have questions.";
  }
  switch (booking.status) {
    case "confirmed":
      return booking.payment?.status === "paid" ? "Paid and confirmed. See you at the club." : "Confirmed. See you at the club.";
    case "pending":
      return "Waiting for the club to confirm. We'll call you shortly.";
    case "awaiting_payment":
      return "Waiting for your payment to go through.";
    case "rejected":
      return booking.rejectionReason ? `Declined: ${booking.rejectionReason}` : "The club couldn't take this booking.";
    case "expired":
      return "Payment wasn't completed in time, so the slot was released.";
    case "cancelled":
      return "Cancelled by the club.";
  }
}

/** "Pool 1" stays as is; "Table 2" becomes "Snooker · Table 2" so the game is always named once. */
function unitTitle(booking: BookingDto): string {
  const game = UNIT_TYPE_LABELS[booking.unitType];
  return booking.unitName.toLowerCase().includes(game.toLowerCase()) ? booking.unitName : `${game} · ${booking.unitName}`;
}

const ACTIVE: BookingStatus[] = ["pending", "awaiting_payment", "confirmed"];

/** "Starts in 1:02:09" before the slot, "In play · 0:24:10 left" during it; null otherwise. */
function countdownText(booking: BookingDto, now: Date | null): string | null {
  if (!now || !ACTIVE.includes(booking.status)) return null;
  const starts = new Date(booking.startsAt).getTime();
  const ends = new Date(booking.endsAt).getTime();
  if (now.getTime() < starts) return `Starts in ${formatCountdown(booking.startsAt, now)}`;
  if (now.getTime() < ends) return `In play · ${formatCountdown(booking.endsAt, now)} left`;
  return null;
}

interface BookingCardProps {
  booking: BookingDto;
  today: IsoDate | null;
  now: Date | null;
  index: number;
}

/** A booking as the customer sees it: view only, no cancel or edit. */
export function BookingCard({ booking, today, now, index }: BookingCardProps) {
  const active = ACTIVE.includes(booking.status);
  const countdown = countdownText(booking, now);
  const rows: [string, string][] = [
    ["Date", today ? formatBusinessDate(booking.businessDate, today) : booking.businessDate],
    ["Time", formatSlotRange(booking.startHour, booking.durationHours)],
    ["Duration", formatDuration(booking.durationHours)],
    ["Amount", booking.amount !== null ? formatInr(booking.amount) : "At the club"],
    ["Payment", paymentLabel(booking)],
  ];

  return (
    <motion.li
      layout="position"
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: Math.min(index, 6) * 0.05, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className={`rounded-card-sm border p-4 ${active ? "border-text/10 bg-surface" : "border-text/6 bg-surface/60"}`}
    >
      <div className="flex items-start gap-3">
        <span aria-hidden className={`grid size-11 shrink-0 place-items-center rounded-full ${active ? "bg-felt/20 text-felt-bright" : "bg-text/6 text-muted"}`}>
          <GameIcon type={booking.unitType} className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="truncate font-display text-lg leading-tight font-semibold text-text">
                {unitTitle(booking)}
              </h3>
              {booking.code && <p className="mt-0.5 font-mono text-xs font-bold tracking-wider text-yellow">{booking.code}</p>}
            </div>
            <BookingStatusBadge status={booking.status} />
          </div>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 rounded-2xl bg-ink/50 p-3 sm:grid-cols-5">
        {rows.map(([term, value]) => (
          <div key={term} className="min-w-0">
            <dt className="text-[10px] font-bold tracking-[0.14em] text-muted uppercase">{term}</dt>
            <dd className="truncate text-sm font-semibold text-text">{value}</dd>
          </div>
        ))}
      </dl>

      {countdown && (
        <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-yellow px-3 py-1 text-xs font-bold text-ink tabular-nums" aria-live="off">
          <Timer aria-hidden className="size-3.5" />
          {countdown}
        </p>
      )}
      <p className="mt-2 text-xs text-muted">{statusNote(booking)}</p>
    </motion.li>
  );
}

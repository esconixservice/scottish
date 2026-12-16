"use client";

import { type BookingDto, businessDateOf, formatBusinessDate, formatInr, formatSlotRange, UNIT_TYPE_LABELS } from "@scottish/shared";
import { motion } from "framer-motion";
import { AlertTriangle, Check, Clock, Loader2, MessageCircle, Phone, SearchX, XCircle } from "lucide-react";
import { useSearchParams } from "next/navigation";
import type { ReactNode } from "react";
import { PillLink } from "@/components/PillButton";
import { Shimmer, StateMessage } from "@/components/StateMessage";
import { statusNote } from "@/features/my-bookings/BookingCard";
import { useBooking, usePublicSettings } from "@/hooks/use-live-data";
import { useHydrated } from "@/hooks/use-hydrated";
import { useNow } from "@/hooks/use-now";
import { telLink, whatsappLink } from "@/lib/brand";
import { enquiryMessage } from "@/lib/booking-messages";
import { useSavedBookingCode } from "@/lib/saved-bookings";
import { BackLink } from "@/components/site/BackLink";

type Tone = "done" | "waiting" | "failed";

function headline(booking: BookingDto): { tone: Tone; title: string } {
  if (booking.payment?.status === "refund_required") return { tone: "failed", title: "Slot no longer available" };
  switch (booking.status) {
    case "confirmed":
      return { tone: "done", title: "You're booked!" };
    case "pending":
      return { tone: "waiting", title: "Request sent" };
    case "awaiting_payment":
      return { tone: "waiting", title: "Confirming payment…" };
    case "expired":
      return { tone: "failed", title: "Payment not completed" };
    case "rejected":
      return { tone: "failed", title: "Booking declined" };
    case "cancelled":
      return { tone: "failed", title: "Booking cancelled" };
  }
}

/** /book/success?id=…: the result of a booking, kept live until it settles. */
export function BookingSuccess() {
  const id = useSearchParams().get("id");
  const hydrated = useHydrated();
  const code = useSavedBookingCode(id);
  const settings = usePublicSettings();
  const booking = useBooking(id, code);
  const now = useNow(60_000);

  const shell = (children: ReactNode) => (
    <div className="mx-auto max-w-xl px-4 pt-6 pb-[calc(var(--safe-bottom)+4rem)] md:pt-10">
      <BackLink href="/" label="Home" className="mb-4" />
      {children}
    </div>
  );

  if (!id || (hydrated && !code)) {
    return shell(
      <StateMessage
        icon={SearchX}
        title="Booking not found here"
        description="Open My Bookings and find it with the phone number you booked with and your booking code."
        action={<PillLink href="/my-bookings">My Bookings</PillLink>}
      />,
    );
  }
  if (!hydrated || booking.isPending) {
    return shell(
      <div role="status" aria-label="Loading booking" className="space-y-4">
        <Shimmer className="mx-auto size-20 rounded-full" />
        <Shimmer className="mx-auto h-8 w-56 rounded-full" />
        <Shimmer className="h-48 rounded-card" />
      </div>,
    );
  }
  if (booking.isError) {
    return shell(
      <StateMessage
        tone="error"
        icon={AlertTriangle}
        title="Couldn't load your booking"
        description="It's saved. Check your connection, or open My Bookings to see it."
        action={<PillLink href="/my-bookings" variant="ghost">My Bookings</PillLink>}
      />,
    );
  }

  const data = booking.data;
  const { tone, title } = headline(data);
  const contact = settings.data?.contact;
  const today = settings.data && now ? businessDateOf(now, settings.data) : null;
  const community = contact?.whatsappCommunityUrl;
  const call = contact ? telLink(contact.phone) : null;
  const chat = contact ? whatsappLink(contact.whatsapp || contact.phone, enquiryMessage(data)) : null;

  return shell(
    <div className="text-center">
      <motion.span
        initial={{ scale: 0.4, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 18 }}
        className={`mx-auto grid size-20 place-items-center rounded-full ${
          tone === "done" ? "bg-felt text-text shadow-glow" : tone === "waiting" ? "border-2 border-yellow/70 bg-ink text-yellow" : "bg-danger/15 text-danger"
        }`}
      >
        {tone === "done" ? (
          <Check aria-hidden strokeWidth={3} className="size-9" />
        ) : data.status === "awaiting_payment" ? (
          <Loader2 aria-hidden className="size-8 animate-spin" />
        ) : tone === "waiting" ? (
          <Clock aria-hidden className="size-8" />
        ) : (
          <XCircle aria-hidden className="size-9" />
        )}
      </motion.span>
      <h1 className="mt-5 font-display text-3xl font-semibold text-text md:text-4xl" aria-live="polite">
        {title}
      </h1>
      <p className="mx-auto mt-2 max-w-sm text-sm text-muted">{statusNote(data)}</p>

      {data.code && (
        <div className="mx-auto mt-6 max-w-xs rounded-card-sm border border-yellow/50 bg-ink px-5 py-4">
          <p className="text-[10px] font-bold tracking-[0.22em] text-muted uppercase">Your booking code</p>
          <p className="mt-1 font-mono text-3xl font-bold tracking-wider text-yellow">{data.code}</p>
          <p className="mt-1.5 text-xs text-muted">Keep it with your phone number to check this booking from any device.</p>
        </div>
      )}

      <motion.dl
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15, duration: 0.4 }}
        className="mt-7 divide-y divide-text/8 rounded-card border border-text/10 bg-surface px-5 text-left"
      >
        {[
          ["Game", `${UNIT_TYPE_LABELS[data.unitType]} · ${data.unitName}`],
          ["When", `${today ? formatBusinessDate(data.businessDate, today) : data.businessDate} · ${formatSlotRange(data.startHour, data.durationHours)}`],
          ["Name", data.customerName],
          ["Amount", data.amount !== null ? `${formatInr(data.amount)}${data.payment?.status === "paid" ? " · paid online" : " · pay at the club"}` : "Pay at the club"],
          ...(data.payment?.razorpayPaymentId ? [["Payment ID", data.payment.razorpayPaymentId]] : []),
        ].map(([term, value]) => (
          <div key={term} className="flex items-baseline justify-between gap-4 py-3.5">
            <dt className="text-xs font-semibold text-muted">{term}</dt>
            <dd className="text-right text-sm font-semibold break-all text-text">{value}</dd>
          </div>
        ))}
      </motion.dl>

      {community && (tone === "done" || tone === "waiting") && (
        <a
          href={community}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 flex items-center gap-3 rounded-card-sm border border-felt/40 bg-felt/10 p-4 text-left outline-none hover:bg-felt/15 focus-visible:ring-2 focus-visible:ring-felt-bright"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-felt text-text">
            <MessageCircle aria-hidden className="size-5" />
          </span>
          <span>
            <span className="block text-sm font-bold text-text">Join our WhatsApp community</span>
            <span className="block text-xs text-muted">Offers, tournaments and table alerts.</span>
          </span>
        </a>
      )}

      <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
        {tone === "failed" ? <PillLink href={`/book/${data.unitType}`}>Pick another time</PillLink> : <PillLink href="/my-bookings">My Bookings</PillLink>}
        <PillLink href="/" variant="ghost">
          Back to home
        </PillLink>
      </div>
      {(call || chat) && (
        <div className="mt-5 flex justify-center gap-5 text-sm">
          {call && (
            <a href={call} className="inline-flex items-center gap-1.5 font-semibold text-text/80 hover:text-text">
              <Phone aria-hidden className="size-4" /> Call the club
            </a>
          )}
          {chat && (
            <a href={chat} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-semibold text-text/80 hover:text-text">
              <MessageCircle aria-hidden className="size-4" /> WhatsApp
            </a>
          )}
        </div>
      )}
    </div>,
  );
}

"use client";

import { type BookingDto, businessDateOf } from "@scottish/shared";
import { AlertTriangle, CalendarPlus } from "lucide-react";
import { useEffect } from "react";
import { Reveal } from "@/components/motion/Reveal";
import { PillLink } from "@/components/PillButton";
import { Shimmer, StateMessage } from "@/components/StateMessage";
import { useHydrated } from "@/hooks/use-hydrated";
import { usePublicSettings, useSavedBookings } from "@/hooks/use-live-data";
import { useNow } from "@/hooks/use-now";
import { ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/api-error";
import { forgetBookings, useSavedBookingList } from "@/lib/saved-bookings";
import { BackLink } from "@/components/site/BackLink";
import { BookingCard } from "./BookingCard";

/**
 * /my-bookings: no login. Shows only the bookings made on this device: their
 * id and code are kept in localStorage when booking, and nothing else can
 * load a booking here (there is no search by phone), so nobody can see
 * someone else's bookings by typing their number. View only.
 */
export function MyBookingsScreen() {
  const hydrated = useHydrated();
  const saved = useSavedBookingList();
  const results = useSavedBookings(saved);
  const settings = usePublicSettings();
  const now = useNow(1000);
  const today = settings.data && now ? businessDateOf(now, settings.data) : null;

  // Bookings the server no longer has (404) are dropped from this device.
  const missing = saved.filter((_, index) => {
    const error = results[index]?.error;
    return error instanceof ApiError && error.status === 404;
  });
  const missingKey = missing.map((entry) => entry.id).join(",");
  useEffect(() => {
    if (missingKey) forgetBookings(missingKey.split(","));
  }, [missingKey]);

  const loaded = results.flatMap((result) => (result.data ? [result.data] : []));
  const loading = !hydrated || results.some((result) => result.isPending);
  const failed = results.filter((result) => result.isError && !(result.error instanceof ApiError && result.error.status === 404));
  const time = now?.getTime() ?? 0;
  const upcoming = loaded.filter((booking) => Date.parse(booking.endsAt) > time).sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt));
  const earlier = loaded.filter((booking) => Date.parse(booking.endsAt) <= time).sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));

  return (
    <div className="mx-auto max-w-3xl px-4 pt-6 pb-[calc(var(--safe-bottom)+4rem)] md:px-6 md:pt-10">
      <Reveal as="header" className="mb-6">
        <BackLink href="/" label="Home" />
        <p className="mt-4 flex items-center gap-2 text-xs font-bold tracking-[0.22em] text-felt-bright uppercase">
          <span aria-hidden className="h-px w-6 bg-felt-bright" />
          My Bookings
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold text-text md:text-5xl">Your bookings</h1>
        <p className="mt-1.5 text-sm text-muted">Bookings made on this phone show up here on their own, with live status.</p>
      </Reveal>

      <Reveal as="section" delay={0.08} aria-labelledby="device-bookings" aria-busy={loading}>
        <h2 id="device-bookings" className="sr-only">
          Bookings on this device
        </h2>
        {!hydrated || (loading && loaded.length === 0) ? (
          <div role="status" aria-label="Loading your bookings" className="space-y-3">
            <Shimmer className="h-40 rounded-card-sm" />
            <Shimmer className="h-40 rounded-card-sm" />
          </div>
        ) : saved.length === 0 ? (
          <StateMessage
            icon={CalendarPlus}
            title="No bookings on this device yet"
            description="Book a table and it will appear here. Bookings show only on the phone they were made on."
            action={<PillLink href="/book">Book Now</PillLink>}
          />
        ) : (
          <div className="space-y-6">
            {failed.length > 0 && (
              <div role="alert" className="flex items-center gap-3 rounded-card-sm border border-danger/40 bg-danger/10 p-3 text-sm text-text">
                <AlertTriangle aria-hidden className="size-4 shrink-0 text-danger" />
                <span className="flex-1">Couldn&apos;t refresh {failed.length === 1 ? "one booking" : `${failed.length} bookings`}. {errorMessage(failed[0]?.error)}</span>
                <button type="button" onClick={() => failed.forEach((result) => void result.refetch())} className="shrink-0 rounded-full border border-text/20 px-3 py-1 text-xs font-bold text-text hover:bg-text/5">
                  Retry
                </button>
              </div>
            )}
            <BookingList title="Upcoming" bookings={upcoming} today={today} now={now} empty="Nothing coming up." />
            {earlier.length > 0 && <BookingList title="Earlier" bookings={earlier} today={today} now={now} />}
          </div>
        )}
      </Reveal>
    </div>
  );
}

function BookingList({ title, bookings, today, now, empty }: { title: string; bookings: BookingDto[]; today: string | null; now: Date | null; empty?: string }) {
  if (bookings.length === 0 && !empty) return null;
  return (
    <div>
      <h3 className="mb-3 text-xs font-bold tracking-[0.2em] text-muted uppercase">{title}</h3>
      {bookings.length === 0 ? (
        <p className="rounded-card-sm border border-dashed border-text/12 p-4 text-sm text-muted">{empty}</p>
      ) : (
        <ul className="space-y-3">
          {bookings.map((booking, index) => (
            <BookingCard key={booking.id} booking={booking} today={today} now={now} index={index} />
          ))}
        </ul>
      )}
    </div>
  );
}

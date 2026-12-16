"use client";

import { BOOKING_CODE_PATTERN, type BookingDto, businessDateOf, normalizeBookingCode, normalizePhone, validatePhone } from "@scottish/shared";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CalendarPlus, Loader2, Search } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { Reveal } from "@/components/motion/Reveal";
import { PillButton, PillLink } from "@/components/PillButton";
import { Shimmer, StateMessage } from "@/components/StateMessage";
import { TextField } from "@/components/TextField";
import { useHydrated } from "@/hooks/use-hydrated";
import { useBookingLookup, usePublicSettings, useSavedBookings } from "@/hooks/use-live-data";
import { useNow } from "@/hooks/use-now";
import { ApiError } from "@/lib/api";
import { errorMessage } from "@/lib/api-error";
import { queryKeys } from "@/lib/query-keys";
import { forgetBookings, saveBooking, useSavedBookingList } from "@/lib/saved-bookings";
import { BackLink } from "@/components/site/BackLink";
import { BookingCard } from "./BookingCard";

/**
 * /my-bookings: no login. Bookings made on this device load by themselves
 * (id + code kept in localStorage); bookings made elsewhere are found with the
 * phone number and booking code together. View only.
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
            description="Book a table and it will appear here. Booked on another phone? Find it below with your number and booking code."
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

      <Reveal delay={0.16}>
        <FindBooking />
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

/** Finds bookings made on another device. Both the phone and the code must match; matches are kept on this device. */
function FindBooking() {
  const queryClient = useQueryClient();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [query, setQuery] = useState<{ phone: string; code: string } | null>(null);
  const lookup = useBookingLookup(query);

  const phoneError = validatePhone(phone);
  const normalizedCode = normalizeBookingCode(code);
  const codeError = !code.trim() ? "Booking code is required" : BOOKING_CODE_PATTERN.test(normalizedCode) ? null : "Codes look like SC-4821";

  const found = lookup.data;
  useEffect(() => {
    if (!found) return;
    for (const booking of found) {
      queryClient.setQueryData(queryKeys.booking(booking.id), booking);
      saveBooking({ id: booking.id, code: booking.code });
    }
  }, [found, queryClient]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    const normalizedPhone = normalizePhone(phone);
    if (phoneError || codeError || !normalizedPhone) return;
    setQuery({ phone: normalizedPhone, code: normalizedCode });
  };

  return (
    <section aria-labelledby="find-booking" className="mt-10 rounded-card border border-text/10 bg-surface p-5 md:p-6">
      <h2 id="find-booking" className="font-display text-xl font-semibold text-text">
        Find a booking
      </h2>
      <p className="mt-1 text-sm text-muted">Booked on another phone? Enter the number you booked with and the code from your confirmation.</p>
      <form noValidate onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-[1fr_0.8fr_auto] sm:items-start">
        <TextField
          label="Phone number"
          prefix="+91"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="98765 43210"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          error={submitted ? phoneError : null}
        />
        <TextField
          label="Booking code"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          placeholder="SC-4821"
          maxLength={12}
          value={code}
          onChange={(event) => setCode(event.target.value)}
          error={submitted ? codeError : null}
        />
        <PillButton type="submit" disabled={lookup.isFetching} className="sm:mt-[1.375rem]">
          {lookup.isFetching ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <Search aria-hidden className="size-4" />}
          Find
        </PillButton>
      </form>

      <div aria-live="polite" className="mt-3 text-sm">
        {lookup.isError ? (
          <p className="font-semibold text-danger">{errorMessage(lookup.error)}</p>
        ) : found && found.length === 0 ? (
          <p className="text-text/80">No booking matches that phone number and code. Check both and try again.</p>
        ) : found ? (
          <p className="font-semibold text-felt-bright">
            Found {found.length === 1 ? "your booking" : `${found.length} bookings`}. {found.length === 1 ? "It's" : "They're"} now listed above.
          </p>
        ) : null}
      </div>
    </section>
  );
}

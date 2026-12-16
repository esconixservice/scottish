"use client";

import {
  type BookingDto,
  bookingPrice,
  type CheckoutDto,
  formatDuration,
  formatInr,
  type IsoDate,
  normalizePhone,
  validateCustomerName,
  validatePhone,
} from "@scottish/shared";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CreditCard, Loader2, PhoneCall, ShieldCheck, Timer } from "lucide-react";
import { type FormEvent, useState } from "react";
import { PillButton } from "@/components/PillButton";
import { TextField } from "@/components/TextField";
import { formatCountdown, useNow } from "@/hooks/use-now";
import { readThemeColors } from "@/hooks/use-theme-colors";
import { ApiError, createBooking, releasePayment, verifyPayment } from "@/lib/api";
import { errorMessage } from "@/lib/api-error";
import { type CustomerProfile, saveCustomerProfile } from "@/lib/customer-profile";
import { queryKeys } from "@/lib/query-keys";
import { openCheckout } from "@/lib/razorpay-checkout";
import { saveBooking } from "@/lib/saved-bookings";

export interface SlotSelection {
  unitId: string;
  unitName: string;
  businessDate: IsoDate;
  startHour: number;
  /** 0.5 or 1. */
  durationHours: number;
  dateLabel: string;
  timeLabel: string;
}

type Phase =
  | { kind: "form" }
  | { kind: "creating" }
  | { kind: "paying"; checkout: CheckoutDto }
  | { kind: "verifying" }
  | { kind: "conflict" }
  | { kind: "error"; message: string };

interface BookingFormProps {
  selection: SlotSelection;
  profile: CustomerProfile | null;
  /** Hourly rate for this game, for the price preview only. The server decides the real price. */
  ratePerHour: number | null;
  /** Online payment is on: the customer pays now and the booking confirms itself. */
  payOnline: boolean;
  /** Called once the booking exists and needs no more input here (confirmed, pending, or payment being confirmed). */
  onDone: (booking: BookingDto) => void;
  onPickAnother: () => void;
}

export function BookingForm({ selection, profile, ratePerHour, payOnline, onDone, onPickAnother }: BookingFormProps) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(profile?.name ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [touched, setTouched] = useState({ name: false, phone: false });
  const [submitted, setSubmitted] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: "form" });

  const nameError = validateCustomerName(name);
  const phoneError = validatePhone(phone);
  const showName = (touched.name || submitted) && nameError;
  const showPhone = (touched.phone || submitted) && phoneError;
  const price = bookingPrice(ratePerHour, selection.durationHours);
  const busy = phase.kind === "creating" || phase.kind === "paying" || phase.kind === "verifying";

  const refreshSlots = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.availabilityAll });
    void queryClient.invalidateQueries({ queryKey: queryKeys.unitsSummary });
  };

  const finish = (booking: BookingDto) => {
    refreshSlots();
    void queryClient.invalidateQueries({ queryKey: queryKeys.customerBookingsAll });
    queryClient.setQueryData(queryKeys.booking(booking.id), booking);
    onDone(booking);
  };

  /** Frees the held slot after a dismissed or failed payment. Best effort: the hold lapses by itself anyway. */
  const release = async (checkout: CheckoutDto, message: string) => {
    try {
      const booking = await releasePayment({ bookingId: checkout.bookingId, razorpayOrderId: checkout.orderId });
      // Paid in the meantime (e.g. the window closed after a successful UPI payment).
      if (booking.status === "confirmed") return finish(booking);
    } catch {
      // Ignore: the hold expires on its own within a few minutes.
    }
    refreshSlots();
    setPhase({ kind: "error", message });
  };

  const pay = async (booking: BookingDto, checkout: CheckoutDto) => {
    setPhase({ kind: "paying", checkout });
    try {
      await openCheckout(checkout, readThemeColors().felt, {
        onSuccess: async (response) => {
          setPhase({ kind: "verifying" });
          try {
            const result = await verifyPayment({
              bookingId: checkout.bookingId,
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
            });
            finish(result.booking);
          } catch {
            // The payment went through at Razorpay; the webhook confirms it. The success page polls the status.
            finish(booking);
          }
        },
        onDismiss: () => void release(checkout, "Payment cancelled. Your slot was released, so you can try again."),
        onFailure: (message) => void release(checkout, `${message} Your slot was released; you can try again.`),
      });
    } catch (error) {
      void release(checkout, error instanceof Error ? error.message : "Couldn't open the payment window.");
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (nameError || phoneError || busy) return;
    const customerPhone = normalizePhone(phone) ?? phone;
    setPhase({ kind: "creating" });
    try {
      const { booking, checkout } = await createBooking({
        unitId: selection.unitId,
        businessDate: selection.businessDate,
        startHour: selection.startHour,
        durationHours: selection.durationHours,
        customerName: name.trim(),
        customerPhone,
      });
      saveCustomerProfile({ name: booking.customerName, phone: booking.customerPhone });
      saveBooking({ id: booking.id, code: booking.code });
      if (checkout) await pay(booking, checkout);
      else finish(booking);
    } catch (error) {
      if (error instanceof ApiError && error.isConflict) {
        refreshSlots();
        setPhase({ kind: "conflict" });
      } else {
        setPhase({ kind: "error", message: errorMessage(error) });
      }
    }
  };

  return (
    <form noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
      <div className="rounded-card-sm border border-felt/40 bg-felt-card p-4">
        {/* The time ("10:30 PM – 11:30 PM") always shows in full; table and day share what's left. */}
        <dl className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-3">
          {[
            ["Table", selection.unitName],
            ["Day", selection.dateLabel],
            ["Time", selection.timeLabel],
          ].map(([term, value]) => (
            <div key={term} className="min-w-0">
              <dt className="text-[10px] font-bold tracking-[0.18em] text-text/70 uppercase">{term}</dt>
              <dd className={`mt-1 text-sm font-bold text-text ${term === "Time" ? "whitespace-nowrap" : "truncate"}`}>{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-3 flex items-center justify-between border-t border-text/15 pt-3">
          <span className="text-sm text-text/80">{formatDuration(selection.durationHours)}</span>
          <span className="font-display text-2xl font-semibold text-text tabular-nums">{price !== null ? formatInr(price) : "Rate at counter"}</span>
        </div>
      </div>

      {phase.kind === "conflict" ? (
        <div role="alert" className="rounded-card-sm border border-danger/50 bg-danger/10 p-4">
          <p className="flex items-center gap-2 font-bold text-text">
            <AlertTriangle aria-hidden className="size-4 text-danger" />
            That slot was just taken
          </p>
          <p className="mt-1 text-sm text-muted">Someone grabbed it a moment ago. The times are refreshed, so pick another one.</p>
          <PillButton type="button" variant="felt" className="mt-3 w-full" onClick={onPickAnother} data-autofocus>
            Pick another time
          </PillButton>
        </div>
      ) : phase.kind === "paying" ? (
        <PayingPanel checkout={phase.checkout} />
      ) : phase.kind === "verifying" ? (
        <div role="status" className="flex items-center justify-center gap-3 rounded-card-sm border border-text/10 bg-ink/50 p-5 text-sm font-semibold text-text">
          <Loader2 aria-hidden className="size-5 animate-spin text-felt-bright" />
          Confirming your payment…
        </div>
      ) : (
        <>
          <TextField
            label="Your name"
            name="name"
            autoComplete="name"
            placeholder="e.g. Arjun Menon"
            value={name}
            maxLength={60}
            onChange={(event) => setName(event.target.value)}
            onBlur={() => setTouched((state) => ({ ...state, name: true }))}
            error={showName ? nameError : null}
            disabled={busy}
            data-autofocus
          />
          <TextField
            label="Mobile number"
            name="phone"
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            prefix="+91"
            placeholder="98765 43210"
            value={phone}
            maxLength={16}
            onChange={(event) => setPhone(event.target.value)}
            onBlur={() => setTouched((state) => ({ ...state, phone: true }))}
            error={showPhone ? phoneError : null}
            disabled={busy}
            hint="10-digit Indian mobile. We use it to find your booking."
          />

          {phase.kind === "error" && (
            <p role="alert" className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2.5 text-sm font-semibold text-text">
              {phase.message}
            </p>
          )}

          <PillButton type="submit" className="w-full" disabled={busy}>
            {phase.kind === "creating" ? (
              <Loader2 aria-hidden className="size-4 animate-spin" />
            ) : payOnline ? (
              <CreditCard aria-hidden className="size-4" />
            ) : null}
            {phase.kind === "creating"
              ? payOnline
                ? "Holding your slot…"
                : "Sending request…"
              : payOnline
                ? price !== null
                  ? `Pay ${formatInr(price)} & book`
                  : "Pay & book"
                : "Request booking"}
          </PillButton>
          <p className="flex items-start justify-center gap-1.5 text-center text-xs text-muted">
            {payOnline ? (
              <>
                <ShieldCheck aria-hidden className="size-3.5 shrink-0 text-felt-bright" />
                Secure payment by Razorpay. We hold the slot for 5 minutes while you pay.
              </>
            ) : (
              <>
                <PhoneCall aria-hidden className="size-3.5 shrink-0 text-felt-bright" />
                No payment now. We&apos;ll call to confirm, then pay at the club.
              </>
            )}
          </p>
        </>
      )}
    </form>
  );
}

function PayingPanel({ checkout }: { checkout: CheckoutDto }) {
  const now = useNow(1000);
  const lapsed = now !== null && now.getTime() >= Date.parse(checkout.expiresAt);
  return (
    <div role="status" className="rounded-card-sm border border-text/10 bg-ink/60 p-5 text-center">
      <Loader2 aria-hidden className="mx-auto size-6 animate-spin text-felt-bright" />
      <p className="mt-3 font-semibold text-text">Finish paying in the Razorpay window</p>
      <p className="mt-1 inline-flex items-center gap-1.5 text-sm text-muted">
        <Timer aria-hidden className="size-4 text-yellow" />
        {lapsed ? "Hold expired" : now ? `Slot held for ${formatCountdown(checkout.expiresAt, now)}` : "Slot held for 5 minutes"}
      </p>
    </div>
  );
}

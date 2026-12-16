"use client";

import { type BookingDto, formatPhone, formatSlotRange } from "@scottish/shared";
import { MessageCircle, PhoneCall } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Modal } from "@/components/admin/Overlay";
import { useToast } from "@/components/admin/Toaster";
import { AdminButton, TextAreaField } from "@/components/admin/ui";
import { adminApi, adminKeys } from "@/lib/admin-api";
import { errorMessage } from "@/lib/api-error";
import { confirmationMessage } from "@/lib/booking-messages";
import { BRAND, whatsappLink } from "@/lib/brand";

/** Confirm, reject and cancel with toasts and cache refresh. Shared by the dashboard and the bookings table. */
export function useBookingActions() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const onSettled = () => {
    void queryClient.invalidateQueries({ queryKey: adminKeys.bookingsAll });
    void queryClient.invalidateQueries({ queryKey: adminKeys.stats });
    void queryClient.invalidateQueries({ queryKey: adminKeys.charts });
  };
  const onError = (error: unknown) => toast({ tone: "error", title: "Action failed", description: errorMessage(error) });

  const confirm = useMutation({
    mutationFn: (booking: BookingDto) => adminApi.confirm(booking.id),
    onSuccess: (booking) => toast({ tone: "success", title: "Booking confirmed", description: `${booking.customerName} · ${booking.unitName}` }),
    onError,
    onSettled,
  });
  const reject = useMutation({
    mutationFn: ({ booking, reason }: { booking: BookingDto; reason?: string }) => adminApi.reject(booking.id, reason),
    onSuccess: (booking) => toast({ tone: "success", title: "Booking rejected", description: `${booking.customerName} · ${booking.unitName}` }),
    onError,
    onSettled,
  });
  const cancel = useMutation({
    mutationFn: (booking: BookingDto) => adminApi.cancel(booking.id),
    onSuccess: (booking) => toast({ tone: "success", title: "Booking cancelled", description: `${booking.customerName} · ${booking.unitName}` }),
    onError,
    onSettled,
  });

  return { confirm, reject, cancel };
}

/**
 * Accepting a pay-at-club request is only allowed after the admin has phoned
 * the customer: the booking is confirmed only from the second button.
 */
export function AcceptDialog({
  booking,
  onClose,
  onConfirm,
  pending,
}: {
  booking: BookingDto | null;
  onClose: () => void;
  onConfirm: () => void;
  pending: boolean;
}) {
  return (
    <Modal
      open={booking !== null}
      onClose={onClose}
      title="Accept booking"
      description={booking ? `${booking.customerName} · ${formatPhone(booking.customerPhone)} · ${booking.unitName}, ${formatSlotRange(booking.startHour, booking.durationHours)}` : undefined}
      footer={
        <>
          <AdminButton variant="ghost" onClick={onClose} data-autofocus>
            Cancel
          </AdminButton>
          <AdminButton icon={PhoneCall} disabled={pending} onClick={onConfirm}>
            Yes, confirmed by call
          </AdminButton>
        </>
      }
    >
      <p className="text-base font-semibold text-ink">Have you confirmed this booking by calling the customer?</p>
      {booking && (
        <a href={`tel:+91${booking.customerPhone.slice(-10)}`} className="mt-2 inline-flex items-center gap-1.5 text-sm font-bold text-felt underline-offset-4 hover:underline">
          <PhoneCall aria-hidden className="size-4" /> Call {formatPhone(booking.customerPhone)}
        </a>
      )}
    </Modal>
  );
}

export function RejectDialog({
  booking,
  onClose,
  onConfirm,
  pending,
}: {
  booking: BookingDto | null;
  onClose: () => void;
  onConfirm: (reason: string) => void;
  pending: boolean;
}) {
  const [reason, setReason] = useState("");
  return (
    <Modal
      open={booking !== null}
      onClose={onClose}
      title="Reject request"
      description={booking ? `${booking.customerName} · ${booking.unitName}. The customer sees the reason.` : undefined}
      footer={
        <>
          <AdminButton variant="ghost" onClick={onClose}>
            Keep pending
          </AdminButton>
          <AdminButton
            variant="outline"
            disabled={pending}
            onClick={() => {
              onConfirm(reason.trim());
              setReason("");
            }}
          >
            Reject booking
          </AdminButton>
        </>
      }
    >
      <TextAreaField
        label="Reason (optional)"
        placeholder="e.g. Table reserved for a tournament"
        maxLength={200}
        value={reason}
        onChange={(event) => setReason(event.target.value)}
        hint={`${reason.length}/200`}
        data-autofocus
      />
    </Modal>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  onClose,
  onConfirm,
  pending,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: () => void;
  pending?: boolean;
}) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      footer={
        <>
          <AdminButton variant="ghost" onClick={onClose} data-autofocus>
            Go back
          </AdminButton>
          <AdminButton disabled={pending} onClick={onConfirm}>
            {confirmLabel}
          </AdminButton>
        </>
      }
    >
      <p className="text-sm text-ink/70">This can&apos;t be undone.</p>
    </Modal>
  );
}

/** Opens WhatsApp with the confirmation (booking code included) prefilled for the customer. */
export function WhatsAppConfirmLink({ booking }: { booking: BookingDto }) {
  const href = whatsappLink(booking.customerPhone, confirmationMessage(booking, BRAND.name));
  if (!href || booking.status !== "confirmed") return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      aria-label={`Send ${booking.customerName} the confirmation on WhatsApp`}
      title="Send confirmation on WhatsApp"
      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-felt/25 px-3 text-xs font-bold text-felt transition-colors outline-none hover:bg-felt/8 focus-visible:ring-2 focus-visible:ring-felt"
    >
      <MessageCircle aria-hidden className="size-3.5" />
      WhatsApp
    </a>
  );
}

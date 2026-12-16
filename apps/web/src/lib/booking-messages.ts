import { type BookingDto, formatDuration, formatInr, formatShortDate, formatSlotRange, UNIT_TYPE_LABELS } from "@scottish/shared";

/** "Snooker · Table 1, Thu 23 Oct, 8:00 – 9:00 PM". */
export function bookingSummary(booking: BookingDto): string {
  return `${UNIT_TYPE_LABELS[booking.unitType]} · ${booking.unitName}, ${formatShortDate(booking.businessDate)}, ${formatSlotRange(booking.startHour, booking.durationHours)}`;
}

/** What the club sends the customer on WhatsApp once a booking is confirmed. */
export function confirmationMessage(booking: BookingDto, clubName: string): string {
  return [
    `Hi ${booking.customerName}, your booking at ${clubName} is confirmed ✅`,
    ``,
    `Booking code: ${booking.code}`,
    `${UNIT_TYPE_LABELS[booking.unitType]} · ${booking.unitName}`,
    `${formatShortDate(booking.businessDate)}, ${formatSlotRange(booking.startHour, booking.durationHours)} (${formatDuration(booking.durationHours)})`,
    ...(booking.amount !== null ? [`Amount: ${formatInr(booking.amount)}${booking.payment?.status === "paid" ? " (paid online)" : " (pay at the club)"}`] : []),
    ``,
    `Check it any time under "My Bookings" with your phone number and this code. See you at the table!`,
  ].join("\n");
}

/** What a customer sends the club about their booking. */
export function enquiryMessage(booking: BookingDto): string {
  return `Hi! About my booking ${booking.code}: ${bookingSummary(booking)}`;
}

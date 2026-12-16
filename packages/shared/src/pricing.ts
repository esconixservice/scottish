/**
 * Booking price rules. The server is the only place a price is decided; the
 * browser uses the same function purely to show a preview.
 *   1 hour  = the game's hourly rate
 *   30 min  = half the hourly rate
 */

/** Price in rupees for `durationHours` at `ratePerHour`, rounded to the paisa. Null when no rate is set. */
export function bookingPrice(ratePerHour: number | null | undefined, durationHours: number): number | null {
  if (ratePerHour === null || ratePerHour === undefined || !Number.isFinite(ratePerHour)) return null;
  return Math.round(ratePerHour * durationHours * 100) / 100;
}

/** Rupees to paise (Razorpay amounts are integers in paise). */
export function toPaise(rupees: number): number {
  return Math.round(rupees * 100);
}

const WHOLE = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
const EXACT = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 150 -> "₹150", 75.5 -> "₹75.50". */
export function formatInr(rupees: number): string {
  return (Number.isInteger(rupees) ? WHOLE : EXACT).format(rupees);
}

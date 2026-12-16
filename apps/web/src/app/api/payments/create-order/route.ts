import { json, parseBody, rateLimit, route } from "@/server/http";
import { startBooking } from "@/server/services/payments";
import { createBookingSchema } from "@/server/validation";

// Runs on the Node.js runtime (the default; `export const runtime` is not allowed with cacheComponents).

/**
 * Creates the booking (awaiting_payment, slot held for 5 minutes) and its
 * Razorpay order. The amount is computed on the server from the admin's
 * hourly rate; nothing price-related is read from the request.
 * With online payment off this creates a pending request (checkout: null).
 */
export const POST = route(async (request) => {
  rateLimit(request, "bookings:create", 10);
  return json(await startBooking(await parseBody(request, createBookingSchema)), 201);
});

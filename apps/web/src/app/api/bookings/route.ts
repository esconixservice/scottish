import { requireAdmin } from "@/server/auth";
import { json, parseBody, parseQuery, rateLimit, route } from "@/server/http";
import { listBookings } from "@/server/services/bookings";
import { startBooking } from "@/server/services/payments";
import { createBookingSchema, listBookingsQuerySchema } from "@/server/validation";

/** Admin list with filters, search, sorting and pagination. */
export const GET = route(async (request) => {
  await requireAdmin(request);
  return json(await listBookings(parseQuery(request, listBookingsQuerySchema)));
});

/**
 * Customer booking. The server picks the flow from its own settings: with
 * online payment on this behaves exactly like /api/payments/create-order, so
 * a client can never book unpaid while payment is required.
 */
export const POST = route(async (request) => {
  rateLimit(request, "bookings:create", 10);
  return json(await startBooking(await parseBody(request, createBookingSchema)), 201);
});

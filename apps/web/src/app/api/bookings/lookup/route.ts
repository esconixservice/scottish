import { json, parseQuery, rateLimit, route } from "@/server/http";
import { lookupBookings } from "@/server/services/bookings";
import { bookingLookupQuerySchema } from "@/server/validation";

/** "Find a booking" from another device: returns only bookings matching BOTH the phone and the code. */
export const GET = route(async (request) => {
  rateLimit(request, "bookings:lookup", 10);
  const { phone, code } = parseQuery(request, bookingLookupQuerySchema);
  return json(await lookupBookings(phone, code));
});

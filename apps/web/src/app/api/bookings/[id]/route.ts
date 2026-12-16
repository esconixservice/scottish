import { badRequest, json, objectId, parse, rateLimit, route } from "@/server/http";
import { bookingForCustomer } from "@/server/services/bookings";
import { bookingCodeSchema } from "@/server/validation";

/**
 * One booking for the device that made it (success page, My Bookings). The
 * booking code travels in a header rather than the URL so it stays out of logs.
 */
export const GET = route<RouteContext<"/api/bookings/[id]">>(async (request, context) => {
  rateLimit(request, "bookings:get", 60);
  const code = request.headers.get("x-booking-code");
  if (!code) throw badRequest("x-booking-code header is required");
  return json(await bookingForCustomer(objectId((await context.params).id), parse(bookingCodeSchema, code)));
});

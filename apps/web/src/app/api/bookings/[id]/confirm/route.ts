import { requireAdmin } from "@/server/auth";
import { json, objectId, route } from "@/server/http";
import { confirmBooking } from "@/server/services/bookings";

/** Admin "Accept": only after confirming the booking with the customer by phone (online payment off). */
export const PATCH = route<RouteContext<"/api/bookings/[id]/confirm">>(async (request, context) => {
  await requireAdmin(request);
  return json(await confirmBooking(objectId((await context.params).id)));
});

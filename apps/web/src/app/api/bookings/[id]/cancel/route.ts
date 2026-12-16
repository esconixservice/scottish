import { requireAdmin } from "@/server/auth";
import { json, objectId, route } from "@/server/http";
import { cancelBooking } from "@/server/services/bookings";

/** Admin cancel. Customers can only view their bookings, so there is no customer path. */
export const PATCH = route<RouteContext<"/api/bookings/[id]/cancel">>(async (request, context) => {
  await requireAdmin(request);
  return json(await cancelBooking(objectId((await context.params).id)));
});

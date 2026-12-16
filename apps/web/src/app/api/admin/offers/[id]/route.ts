import { requireAdmin } from "@/server/auth";
import { json, noContent, objectId, parseBody, route } from "@/server/http";
import { offers } from "@/server/services/content";
import { updateOfferSchema } from "@/server/validation";

export const PATCH = route<RouteContext<"/api/admin/offers/[id]">>(async (request, context) => {
  await requireAdmin(request);
  return json(await offers.update(objectId((await context.params).id), await parseBody(request, updateOfferSchema)));
});

export const DELETE = route<RouteContext<"/api/admin/offers/[id]">>(async (request, context) => {
  await requireAdmin(request);
  await offers.remove(objectId((await context.params).id));
  return noContent();
});

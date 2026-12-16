import { requireAdmin } from "@/server/auth";
import { json, noContent, objectId, parseBody, route } from "@/server/http";
import { membershipPlans } from "@/server/services/content";
import { updateMembershipSchema } from "@/server/validation";

export const PATCH = route<RouteContext<"/api/admin/membership/[id]">>(async (request, context) => {
  await requireAdmin(request);
  return json(await membershipPlans.update(objectId((await context.params).id), await parseBody(request, updateMembershipSchema)));
});

export const DELETE = route<RouteContext<"/api/admin/membership/[id]">>(async (request, context) => {
  await requireAdmin(request);
  await membershipPlans.remove(objectId((await context.params).id));
  return noContent();
});

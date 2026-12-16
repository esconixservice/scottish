import { requireAdmin } from "@/server/auth";
import { json, parseBody, route } from "@/server/http";
import { membershipPlans } from "@/server/services/content";
import { reorderSchema } from "@/server/validation";

/** Body: { ids: [...] }, every item id in the new order, top to bottom. */
export const PUT = route(async (request) => {
  await requireAdmin(request);
  return json(await membershipPlans.reorder((await parseBody(request, reorderSchema)).ids));
});

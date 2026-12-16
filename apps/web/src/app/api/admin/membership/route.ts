import { requireAdmin } from "@/server/auth";
import { json, parseBody, route } from "@/server/http";
import { membershipPlans } from "@/server/services/content";
import { createMembershipSchema } from "@/server/validation";

export const GET = route(async (request) => {
  await requireAdmin(request);
  return json(await membershipPlans.listAll());
});

export const POST = route(async (request) => {
  await requireAdmin(request);
  return json(await membershipPlans.create(await parseBody(request, createMembershipSchema)), 201);
});

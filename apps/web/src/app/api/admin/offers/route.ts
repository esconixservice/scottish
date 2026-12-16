import { requireAdmin } from "@/server/auth";
import { json, parseBody, route } from "@/server/http";
import { offers } from "@/server/services/content";
import { createOfferSchema } from "@/server/validation";

export const GET = route(async (request) => {
  await requireAdmin(request);
  return json(await offers.listAll());
});

export const POST = route(async (request) => {
  await requireAdmin(request);
  return json(await offers.create(await parseBody(request, createOfferSchema)), 201);
});

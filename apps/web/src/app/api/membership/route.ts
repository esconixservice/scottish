import { json, route } from "@/server/http";
import { membershipPlans } from "@/server/services/content";

/** Visible membership items for the home page, in the admin's order. */
export const GET = route(async () => json(await membershipPlans.listPublic()));

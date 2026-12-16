import { json, route } from "@/server/http";
import { offers } from "@/server/services/content";

/** Visible offers items for the home page, in the admin's order. */
export const GET = route(async () => json(await offers.listPublic()));

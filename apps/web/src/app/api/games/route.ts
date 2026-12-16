import { json, route } from "@/server/http";
import { getGames } from "@/server/services/games";

/** Bookable games (those with active units): slug, name, rate, card photo, unit count and units free now. */
export const GET = route(async () => json(await getGames()));

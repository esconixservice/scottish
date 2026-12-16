import "server-only";

import { type GameDto, UNIT_NOUNS, UNIT_TYPE_LABELS, UNIT_TYPES } from "@scottish/shared";
import { getUnitsSummary } from "./availability";
import { getSettings } from "./settings";

/**
 * The games customers can book, for the /book picker: name, rate, card photo
 * and how many units are free right now. A game with no active units is left
 * out (the admin deactivates a game by deactivating its units).
 */
export async function getGames(): Promise<GameDto[]> {
  const [settings, summary] = await Promise.all([getSettings(), getUnitsSummary()]);
  return UNIT_TYPES.filter((type) => summary[type].total > 0).map((type) => ({
    slug: type,
    name: UNIT_TYPE_LABELS[type],
    unitNoun: UNIT_NOUNS[type],
    ratePerHour: settings.hourlyRates[type],
    imageUrl: settings.gameImages[type],
    unitCount: summary[type].total,
    freeNowCount: summary[type].free,
  }));
}

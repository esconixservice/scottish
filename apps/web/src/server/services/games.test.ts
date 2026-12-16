import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestMongo, type TestMongo } from "../../../test/mongo";
import { setClock } from "../clock";
import { connectDb, disconnectDb } from "../db";
import { UnitModel } from "../models";
import { getGames } from "./games";
import { clearSettingsCache, updateSettings } from "./settings";

/** IST wall-clock time on 22 Oct 2026. */
const ist = (hour: number) => new Date(Date.UTC(2026, 9, 22, hour, 0) - 330 * 60_000);

describe("bookable games", () => {
  let mongo: TestMongo;

  beforeAll(async () => {
    mongo = await startTestMongo("games");
    await connectDb(mongo.uri);
    clearSettingsCache();
    setClock(() => ist(20));
    await UnitModel.create([
      { name: "Snooker 1", type: "snooker" },
      { name: "Snooker 2", type: "snooker", status: "busy", busyUntil: ist(22) },
      { name: "PS5 #1", type: "ps5", status: "busy", busyUntil: ist(22) },
      // An inactive unit doesn't make its game bookable.
      { name: "Pool 1", type: "pool", isActive: false },
    ]);
    await updateSettings({ hourlyRates: { snooker: 300 }, gameImages: { snooker: "https://example.com/snooker.jpg" } });
  });

  afterAll(async () => {
    setClock(null);
    await disconnectDb();
    await mongo?.stop();
  });

  it("lists games with active units, with rate, photo, unit count and units free now", async () => {
    await expect(getGames()).resolves.toEqual([
      { slug: "snooker", name: "Snooker", unitNoun: "table", ratePerHour: 300, imageUrl: "https://example.com/snooker.jpg", unitCount: 2, freeNowCount: 1 },
      { slug: "ps5", name: "PS5", unitNoun: "station", ratePerHour: null, imageUrl: "", unitCount: 1, freeNowCount: 0 },
    ]);
  });

  it("keeps the other games' photos when one is changed", async () => {
    await updateSettings({ gameImages: { ps5: "/images/ps5.jpeg" } });
    const games = await getGames();
    expect(games.map((game) => game.imageUrl)).toEqual(["https://example.com/snooker.jpg", "/images/ps5.jpeg"]);
  });

  it("rejects a photo that isn't an https URL or a site path", async () => {
    const { updateSettingsSchema } = await import("../validation");
    expect(updateSettingsSchema.safeParse({ gameImages: { pool: "javascript:alert(1)" } }).success).toBe(false);
    expect(updateSettingsSchema.safeParse({ gameImages: { pool: "http://example.com/a.jpg" } }).success).toBe(false);
    expect(updateSettingsSchema.safeParse({ gameImages: { pool: "" } }).success).toBe(true);
  });
});

import type { UnitType } from "@scottish/shared";

export const SEED_UNITS: { name: string; type: UnitType }[] = [
  { name: "Snooker 1", type: "snooker" },
  { name: "Snooker 2", type: "snooker" },
  { name: "Pool 1", type: "pool" },
  { name: "Pool 2", type: "pool" },
  { name: "PS5 1", type: "ps5" },
  { name: "PS5 2", type: "ps5" },
];

/** Units that start out busy, and for how many minutes. */
export const SEED_BUSY_MINUTES: Record<string, number> = {
  "Snooker 2": 45,
  "PS5 1": 80,
};

/** Demo hourly rates in rupees. Change them in Admin → Settings. */
export const SEED_RATES: Record<UnitType, number> = { snooker: 300, pool: 200, ps5: 150 };

export const SEED_MEMBERSHIP = [
  {
    name: "Silver",
    tier: "silver" as const,
    price: 1499,
    duration: "1 month",
    benefits: ["8 hours of snooker or pool", "10% off food & drinks", "Priority weekend booking"],
  },
  {
    name: "Gold",
    tier: "gold" as const,
    price: 2499,
    duration: "1 month",
    benefits: ["16 hours on any game", "Free soft drink every visit", "Bring a friend free once a week"],
  },
];

/** validTill is filled in by the seed (relative to today) so demo offers never start out expired. */
export const SEED_OFFERS = [
  {
    tag: "STUDENT SPECIAL",
    title: "Student weekday deal",
    value: "FLAT 25%",
    valueLabel: "OFF",
    games: ["snooker", "pool"] as ("snooker" | "pool" | "ps5")[],
    timeText: "11 AM – 5 PM, Mon–Fri",
    validDays: 30,
  },
  {
    tag: "HAPPY HOURS",
    title: "PS5 afternoons",
    value: "₹99",
    valueLabel: "/ HR",
    games: ["ps5"] as ("snooker" | "pool" | "ps5")[],
    timeText: "Daily till 4 PM",
    validDays: 14,
  },
];

export const SEED_CUSTOMERS = [
  "Arjun Menon",
  "Fathima Rinsha",
  "Nihal K",
  "Sreya Nair",
  "Ameen Ali",
  "Vishnu Prasad",
  "Adil Rahman",
  "Nandana S",
  "Jithin Raj",
  "Shahid P",
  "Anand Krishna",
  "Rahul Dev",
];

export const SEED_REJECTION_REASONS = [
  "Table reserved for a tournament",
  "Console under maintenance that hour",
  "Duplicate request",
];

/** Evening-heavy hour weights, so the peak-hours chart has a believable shape. */
export const SEED_HOUR_WEIGHTS: Record<number, number> = {
  12: 1,
  13: 1,
  14: 1,
  15: 2,
  16: 2,
  17: 3,
  18: 4,
  19: 5,
  20: 6,
  21: 6,
  22: 5,
  23: 4,
  0: 3,
  1: 2,
  2: 1,
  3: 1,
};

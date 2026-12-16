import type { IsoDate, UnitType } from "@scottish/shared";

export const queryKeys = {
  live: ["live"] as const,
  unitsSummary: ["units", "summary"] as const,
  games: ["units", "games"] as const,
  availabilityAll: ["availability"] as const,
  availability: (type: UnitType, date: IsoDate) => ["availability", type, date] as const,
  booking: (id: string) => ["bookings", "one", id] as const,
  /** Every customer-side booking query (single bookings and lookups). */
  customerBookingsAll: ["bookings"] as const,
  bookingLookup: (phone: string, code: string) => ["bookings", "lookup", phone, code] as const,
  publicSettings: ["settings", "public"] as const,
  membership: ["content", "membership"] as const,
  offers: ["content", "offers"] as const,
  contentAll: ["content"] as const,
};

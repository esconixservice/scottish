/** Game types the club offers. Units (tables and stations) of each type are managed by the admin. */
export const UNIT_TYPES = ["snooker", "pool", "ps5"] as const;
export type UnitType = (typeof UNIT_TYPES)[number];

export const UNIT_STATUSES = ["free", "busy", "maintenance"] as const;
export type UnitStatus = (typeof UNIT_STATUSES)[number];

/**
 * Booking lifecycle.
 * - Online payment ON:  awaiting_payment → confirmed (signature verified) or expired (hold lapsed, failed, dismissed).
 * - Online payment OFF: pending → confirmed (admin confirmed by phone) or rejected.
 * - Any active booking may be cancelled.
 */
export const BOOKING_STATUSES = ["pending", "awaiting_payment", "confirmed", "rejected", "cancelled", "expired"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/**
 * Statuses that hold a slot. Only one booking per unit and 30-minute cell may
 * be in one of these (a unique index enforces it). An `awaiting_payment`
 * booking whose hold has lapsed is swept to `expired` before new inserts and
 * is ignored by availability reads even before the sweep runs.
 */
export const SLOT_HOLDING_STATUSES = ["pending", "awaiting_payment", "confirmed"] as const satisfies readonly BookingStatus[];
export type SlotHoldingStatus = (typeof SLOT_HOLDING_STATUSES)[number];

export const BOOKING_STATUS_LABELS: Record<BookingStatus, string> = {
  pending: "Pending",
  awaiting_payment: "Awaiting payment",
  confirmed: "Confirmed",
  rejected: "Rejected",
  cancelled: "Cancelled",
  expired: "Expired",
};

export const BOOKING_SOURCES = ["online", "walk-in"] as const;
export type BookingSource = (typeof BOOKING_SOURCES)[number];

/** Payment state of a booking paid online. `refund_required`: money was captured after the slot went to someone else. */
export const PAYMENT_STATUSES = ["created", "paid", "failed", "refund_required"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const SLOT_STATES = ["available", "pending", "booked", "busy", "maintenance", "past"] as const;
export type SlotState = (typeof SLOT_STATES)[number];

export const UNIT_TYPE_LABELS: Record<UnitType, string> = {
  snooker: "Snooker",
  pool: "Pool",
  ps5: "PS5",
};

/** What one unit of a type is called: "Pick a table". */
export const UNIT_NOUNS: Record<UnitType, string> = {
  snooker: "table",
  pool: "table",
  ps5: "station",
};

export function isUnitType(value: unknown): value is UnitType {
  return typeof value === "string" && (UNIT_TYPES as readonly string[]).includes(value);
}

/** Minutes an unpaid online booking holds its slot while the customer pays. */
export const PAYMENT_HOLD_MINUTES = 5;

/** Look of a membership plan's card and tick: metallic silver, gold, or an admin-picked colour. */
export const MEMBERSHIP_TIERS = ["silver", "gold", "custom"] as const;
export type MembershipTier = (typeof MEMBERSHIP_TIERS)[number];

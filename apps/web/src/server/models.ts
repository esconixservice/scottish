import "server-only";

import {
  BOOKING_SOURCES,
  BOOKING_STATUSES,
  type BookingSource,
  MEMBERSHIP_TIERS,
  type MembershipTier,
  PAYMENT_STATUSES,
  type PaymentStatus,
  type BookingStatus,
  SLOT_HOLDING_STATUSES,
  UNIT_STATUSES,
  UNIT_TYPES,
  type UnitStatus,
  type UnitType,
} from "@scottish/shared";
import { randomInt } from "node:crypto";
import mongoose, { type Model, Schema, type Types } from "mongoose";

/** Reuses compiled models across hot reloads and warm serverless invocations. */
export function defineModel<T>(name: string, schema: Schema<T>, collection?: string): Model<T> {
  const existing = mongoose.models[name] as Model<T> | undefined;
  if (existing) {
    const existingPaths = Object.keys(existing.schema.paths).sort();
    const currentPaths = Object.keys(schema.paths).sort();
    if (existingPaths.length === currentPaths.length && existingPaths.every((path, index) => path === currentPaths[index])) {
      return existing;
    }
    // Next dev hot reload can keep a compiled model after fields are added to
    // the source schema. Mongoose then strips those fields from strict writes.
    mongoose.deleteModel(name);
  }
  return mongoose.model<T>(name, schema, collection);
}

type Timestamps = { createdAt: Date; updatedAt: Date };

// ---------- Unit ----------

export interface Unit {
  name: string;
  type: UnitType;
  status: UnitStatus;
  busyUntil: Date | null;
  isActive: boolean;
}
export type UnitRecord = Unit & { _id: Types.ObjectId } & Timestamps;

const UnitSchema = new Schema<Unit>(
  {
    name: { type: String, required: true, trim: true },
    type: { type: String, required: true, enum: UNIT_TYPES },
    status: { type: String, required: true, enum: UNIT_STATUSES, default: "free" },
    busyUntil: { type: Date, default: null },
    isActive: { type: Boolean, required: true, default: true },
  },
  { timestamps: true },
);
UnitSchema.index({ type: 1, name: 1 }, { unique: true });
UnitSchema.index({ status: 1, busyUntil: 1 });
export const UnitModel = defineModel("Unit", UnitSchema);

// ---------- Booking ----------

export interface Booking {
  /** Short customer-facing code, "SC-4821". Not unique on its own: lookups need phone and code together. */
  code: string;
  unitId: Types.ObjectId;
  unitType: UnitType;
  /** Business session date (YYYY-MM-DD, Asia/Kolkata). 1 AM slots belong to the previous day. */
  businessDate: string;
  /** Real clock hour the booking starts at, 0 to 23.5 in half-hour steps (20.5 = 8:30 PM). */
  startHour: number;
  /** 0.5 or 1 for new bookings; older bookings may hold other whole hours. */
  durationHours: number;
  /** Clock-based 30-minute cell ids the booking occupies (see `slotCells`). Missing on bookings made before half-hour slots. */
  cells?: number[];
  /** Absolute start instant, denormalized for sorting and range queries. */
  startsAt: Date;
  customerName: string;
  /** Canonical 10-digit Indian mobile number. */
  customerPhone: string;
  /** Rate and price snapshotted by the server at booking creation. Null if no rate was configured. */
  pricePerHour: number | null;
  amount: number | null;
  status: BookingStatus;
  source: BookingSource;
  rejectionReason: string | null;
  confirmedAt: Date | null;
  /** Set only while status is awaiting_payment: the slot frees itself at this instant. */
  holdExpiresAt: Date | null;
  payment: BookingPayment | null;
}

export interface BookingPayment {
  status: PaymentStatus;
  razorpayOrderId: string;
  razorpayPaymentId: string | null;
  amountPaise: number;
  paidAt: Date | null;
}

const BookingPaymentSchema = new Schema<BookingPayment>(
  {
    status: { type: String, required: true, enum: PAYMENT_STATUSES, default: "created" },
    razorpayOrderId: { type: String, required: true },
    razorpayPaymentId: { type: String, default: null },
    amountPaise: { type: Number, required: true, min: 100 },
    paidAt: { type: Date, default: null },
  },
  { _id: false },
);
export type BookingRecord = Booking & { _id: Types.ObjectId } & Timestamps;

/** "SC-" and 4 random digits. Paired with the phone number it identifies a booking for the customer. */
export function newBookingCode(): string {
  return `SC-${randomInt(1000, 10000)}`;
}

const BookingSchema = new Schema<Booking>(
  {
    code: { type: String, required: true, match: /^SC-\d{4}$/, default: newBookingCode },
    unitId: { type: Schema.Types.ObjectId, ref: "Unit", required: true },
    unitType: { type: String, required: true, enum: UNIT_TYPES },
    businessDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    startHour: { type: Number, required: true, min: 0, max: 23.5 },
    durationHours: { type: Number, required: true, min: 0.5, max: 4, default: 1 },
    cells: { type: [Number], default: undefined },
    startsAt: { type: Date, required: true },
    customerName: { type: String, required: true, trim: true, minlength: 2, maxlength: 60 },
    customerPhone: { type: String, required: true, match: /^[6-9]\d{9}$/ },
    pricePerHour: { type: Number, min: 0, max: 100_000, default: null },
    amount: { type: Number, min: 0, max: 400_000, default: null },
    status: { type: String, required: true, enum: BOOKING_STATUSES, default: "pending" },
    source: { type: String, required: true, enum: BOOKING_SOURCES, default: "online" },
    rejectionReason: { type: String, default: null, maxlength: 200 },
    confirmedAt: { type: Date, default: null },
    holdExpiresAt: { type: Date, default: null },
    payment: { type: BookingPaymentSchema, default: null },
  },
  { timestamps: true },
);

/**
 * Double-booking guard: at most one active (pending, awaiting_payment or
 * confirmed) booking per unit and start slot, enforced by MongoDB itself so it
 * holds under concurrent requests. Rejected, cancelled and expired bookings
 * fall outside the partial filter and free the slot. A lapsed payment hold is
 * swept to "expired" right before every insert (see sweepExpiredHolds).
 */
export const SLOT_UNIQUE_INDEX = "unique_active_booking_per_slot";
BookingSchema.index(
  { unitId: 1, businessDate: 1, startHour: 1 },
  {
    name: SLOT_UNIQUE_INDEX,
    unique: true,
    partialFilterExpression: { status: { $in: [...SLOT_HOLDING_STATUSES] } },
  },
);

/**
 * Overlap guard for half-hour slots: a multikey unique index over the cells a
 * booking covers, so no two active bookings on a unit can share a 30-minute
 * cell. The `$exists` filter lets the index build on databases that still hold
 * bookings made before `cells` existed (the migration script backfills them).
 */
export const CELL_UNIQUE_INDEX = "unique_active_booking_per_cell";
BookingSchema.index(
  { unitId: 1, businessDate: 1, cells: 1 },
  {
    name: CELL_UNIQUE_INDEX,
    unique: true,
    partialFilterExpression: { status: { $in: [...SLOT_HOLDING_STATUSES] }, cells: { $exists: true } },
  },
);
BookingSchema.index({ businessDate: 1, status: 1 });
BookingSchema.index({ status: 1, holdExpiresAt: 1 });
BookingSchema.index({ "payment.razorpayOrderId": 1 }, { unique: true, partialFilterExpression: { "payment.razorpayOrderId": { $type: "string" } } });
BookingSchema.index({ customerPhone: 1, startsAt: -1 });
BookingSchema.index({ customerPhone: 1, code: 1 });
BookingSchema.index({ status: 1, createdAt: -1 });
export const BookingModel = defineModel("Booking", BookingSchema);

// ---------- Blocked slot ----------

/** A 30-minute cell an admin has taken out of the booking grid (tournament, private event, repairs...). */
export interface BlockedSlot {
  unitId: Types.ObjectId;
  businessDate: string;
  startHour: number;
  reason: string;
}
export type BlockedSlotRecord = BlockedSlot & { _id: Types.ObjectId } & Timestamps;

const BlockedSlotSchema = new Schema<BlockedSlot>(
  {
    unitId: { type: Schema.Types.ObjectId, ref: "Unit", required: true },
    businessDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    startHour: { type: Number, required: true, min: 0, max: 23.5 },
    reason: { type: String, required: true, trim: true, maxlength: 200 },
  },
  { timestamps: true },
);
BlockedSlotSchema.index({ unitId: 1, businessDate: 1, startHour: 1 }, { unique: true });
BlockedSlotSchema.index({ businessDate: 1 });
export const BlockedSlotModel = defineModel("BlockedSlot", BlockedSlotSchema);

// ---------- Settings (singleton) ----------

export const DEFAULT_CONTACT = {
  address: "Kannur District, Kerala",
  phone: "",
  whatsapp: "",
  instagram: "",
  mapLink: "",
  mapEmbedUrl: "",
  whatsappCommunityUrl: "",
} as const;

export const DEFAULT_SETTINGS = {
  key: "global",
  arenaName: "Scottish Club",
  // 11:00 AM to 1:00 AM: the session runs past midnight.
  openHour: 11,
  closeHour: 1,
  slotDurationHours: 1,
  bookingWindowDays: 3,
  hourlyRates: { snooker: null, pool: null, ps5: null },
  gameImages: { snooker: "", pool: "", ps5: "" },
  onlinePaymentEnabled: false,
  contact: DEFAULT_CONTACT,
  membershipSubtitle: "Exclusive member perks",
} as const;

export interface Settings {
  key: string;
  arenaName: string;
  openHour: number;
  closeHour: number;
  slotDurationHours: number;
  bookingWindowDays: number;
  hourlyRates: Record<UnitType, number | null>;
  gameImages?: Partial<Record<UnitType, string>>;
  onlinePaymentEnabled: boolean;
  membershipSubtitle: string;
  contact: {
    address: string;
    phone: string;
    whatsapp: string;
    instagram: string;
    mapLink: string;
    mapEmbedUrl: string;
    whatsappCommunityUrl: string;
  };
}

const rate = { type: Number, min: 0, max: 100_000, default: null };
const gameImage = { type: String, trim: true, maxlength: 500, default: "" };
const contactText = (max: number) => ({ type: String, trim: true, default: "", maxlength: max });

const SettingsSchema = new Schema<Settings>(
  {
    key: { type: String, required: true, unique: true, default: DEFAULT_SETTINGS.key },
    arenaName: { type: String, required: true, trim: true, default: DEFAULT_SETTINGS.arenaName },
    membershipSubtitle: { type: String, trim: true, maxlength: 60, default: DEFAULT_SETTINGS.membershipSubtitle },
    openHour: { type: Number, required: true, min: 0, max: 23, default: DEFAULT_SETTINGS.openHour },
    closeHour: { type: Number, required: true, min: 0, max: 23, default: DEFAULT_SETTINGS.closeHour },
    slotDurationHours: { type: Number, required: true, min: 1, max: 4, default: DEFAULT_SETTINGS.slotDurationHours },
    bookingWindowDays: { type: Number, required: true, min: 1, max: 14, default: DEFAULT_SETTINGS.bookingWindowDays },
    hourlyRates: {
      snooker: rate,
      pool: rate,
      ps5: rate,
    },
    gameImages: {
      snooker: gameImage,
      pool: gameImage,
      ps5: gameImage,
    },
    onlinePaymentEnabled: { type: Boolean, required: true, default: false },
    contact: {
      address: contactText(200),
      phone: contactText(10),
      whatsapp: contactText(10),
      instagram: contactText(30),
      mapLink: contactText(500),
      mapEmbedUrl: contactText(1000),
      whatsappCommunityUrl: contactText(300),
    },
  },
  { timestamps: true },
);
export const SettingsModel = defineModel("Settings", SettingsSchema, "settings");

// ---------- Display-only content: membership and offers ----------

export interface MembershipPlan {
  name: string;
  tier: MembershipTier;
  tierColor: string;
  price: number;
  duration: string;
  benefits: string[];
  isVisible: boolean;
  sortOrder: number;
}
export type MembershipPlanRecord = MembershipPlan & { _id: Types.ObjectId } & Timestamps;

const MembershipPlanSchema = new Schema<MembershipPlan>(
  {
    name: { type: String, required: true, trim: true, maxlength: 40 },
    tier: { type: String, required: true, enum: MEMBERSHIP_TIERS, default: "silver" },
    tierColor: { type: String, trim: true, default: "", match: /^(#[0-9a-fA-F]{6})?$/ },
    price: { type: Number, required: true, min: 0, max: 1_000_000 },
    duration: { type: String, required: true, trim: true, maxlength: 30 },
    benefits: { type: [{ type: String, trim: true, maxlength: 80 }], default: [] },
    isVisible: { type: Boolean, required: true, default: true },
    sortOrder: { type: Number, required: true, default: 0 },
  },
  { timestamps: true },
);
MembershipPlanSchema.index({ isVisible: 1, sortOrder: 1 });
export const MembershipPlanModel = defineModel("MembershipPlan", MembershipPlanSchema, "membership_plans");

export interface Offer {
  tag: string;
  title: string;
  value: string;
  valueLabel: string;
  games: UnitType[];
  timeText: string;
  /** Last IST date the offer runs (YYYY-MM-DD), or null for no end date. */
  validTill: string | null;
  imageUrl: string;
  isVisible: boolean;
  sortOrder: number;
}
export type OfferRecord = Offer & { _id: Types.ObjectId } & Timestamps;

const OfferSchema = new Schema<Offer>(
  {
    tag: { type: String, trim: true, default: "", maxlength: 24 },
    title: { type: String, required: true, trim: true, maxlength: 60 },
    value: { type: String, required: true, trim: true, maxlength: 16 },
    valueLabel: { type: String, trim: true, default: "", maxlength: 16 },
    games: { type: [{ type: String, enum: UNIT_TYPES }], default: [] },
    timeText: { type: String, trim: true, default: "", maxlength: 40 },
    validTill: { type: String, default: null, match: /^\d{4}-\d{2}-\d{2}$/ },
    imageUrl: { type: String, trim: true, default: "", maxlength: 500 },
    isVisible: { type: Boolean, required: true, default: true },
    sortOrder: { type: Number, required: true, default: 0 },
  },
  { timestamps: true },
);
OfferSchema.index({ isVisible: 1, sortOrder: 1 });
export const OfferModel = defineModel("Offer", OfferSchema);

// ---------- Razorpay webhook events (idempotency) ----------

/** One row per processed webhook delivery, so a retried event is acknowledged without being applied twice. */
export interface PaymentWebhookEvent {
  eventId: string;
  event: string;
  orderId: string | null;
}

const PaymentWebhookEventSchema = new Schema<PaymentWebhookEvent>(
  {
    eventId: { type: String, required: true, unique: true },
    event: { type: String, required: true },
    orderId: { type: String, default: null },
  },
  { timestamps: true },
);
// Razorpay retries for about a day; keep a week of ids, then let MongoDB drop them.
PaymentWebhookEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 7 * 24 * 3600 });
export const PaymentWebhookEventModel = defineModel("PaymentWebhookEvent", PaymentWebhookEventSchema, "payment_webhook_events");

// ---------- Admin ----------

export interface Admin {
  email: string;
  passwordHash: string;
  name: string;
}
export type AdminRecord = Admin & { _id: Types.ObjectId };

const AdminSchema = new Schema<Admin>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    name: { type: String, required: true, trim: true },
  },
  { timestamps: true },
);
export const AdminModel = defineModel("Admin", AdminSchema);

// ---------- Live revision ----------

/**
 * A counter bumped on every change. Clients poll it (cheap) and refetch only
 * when it moves: the serverless replacement for socket.io events.
 */
export interface LiveState {
  _id: string;
  revision: number;
}

const LiveStateSchema = new Schema<LiveState>(
  { _id: { type: String }, revision: { type: Number, required: true, default: 0 } },
  { timestamps: true, collection: "live" },
);
export const LiveStateModel = defineModel("LiveState", LiveStateSchema);

// ---------- Admin booking notifications ----------

export interface AdminBookingNotification {
  bookingId: Types.ObjectId;
  title: string;
  message: string;
  booking: {
    customerName: string;
    unitName: string;
    unitType: UnitType;
    businessDate: string;
    startHour: number;
    durationHours: number;
    status: BookingStatus;
  };
  readBy: Types.ObjectId[];
}
export type AdminBookingNotificationRecord = AdminBookingNotification & { _id: Types.ObjectId } & Timestamps;

const AdminBookingNotificationSchema = new Schema<AdminBookingNotification>(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: "Booking", required: true, unique: true },
    title: { type: String, required: true, default: "New Booking Received" },
    message: { type: String, required: true },
    booking: {
      customerName: { type: String, required: true },
      unitName: { type: String, required: true },
      unitType: { type: String, required: true, enum: UNIT_TYPES },
      businessDate: { type: String, required: true },
      startHour: { type: Number, required: true },
      durationHours: { type: Number, required: true },
      status: { type: String, required: true, enum: BOOKING_STATUSES },
    },
    readBy: { type: [Schema.Types.ObjectId], default: [] },
  },
  { timestamps: true },
);
AdminBookingNotificationSchema.index({ createdAt: -1 });
AdminBookingNotificationSchema.index({ readBy: 1, createdAt: -1 });
export const AdminBookingNotificationModel = defineModel("AdminBookingNotification", AdminBookingNotificationSchema);

// ---------- Admin device push subscriptions ----------

export interface AdminDeviceSubscription {
  adminId: Types.ObjectId;
  endpoint: string;
  expirationTime: number | null;
  keys: { p256dh: string; auth: string };
}
export type AdminDeviceSubscriptionRecord = AdminDeviceSubscription & { _id: Types.ObjectId } & Timestamps;

const AdminDeviceSubscriptionSchema = new Schema<AdminDeviceSubscription>(
  {
    adminId: { type: Schema.Types.ObjectId, ref: "Admin", required: true },
    endpoint: { type: String, required: true, unique: true },
    expirationTime: { type: Number, default: null },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
  },
  { timestamps: true },
);
AdminDeviceSubscriptionSchema.index({ adminId: 1, createdAt: -1 });
export const AdminDeviceSubscriptionModel = defineModel("AdminDeviceSubscription", AdminDeviceSubscriptionSchema);

export const ALL_MODELS: Model<never>[] = [
  UnitModel,
  BookingModel,
  BlockedSlotModel,
  SettingsModel,
  MembershipPlanModel,
  OfferModel,
  PaymentWebhookEventModel,
  AdminModel,
  LiveStateModel,
  AdminBookingNotificationModel,
  AdminDeviceSubscriptionModel,
] as unknown as Model<never>[];

import "server-only";

import {
  BOOKING_CODE_PATTERN,
  BOOKING_DURATIONS,
  BOOKING_SORT_FIELDS,
  BOOKING_STATUSES,
  CUSTOMER_NAME_MAX,
  CUSTOMER_NAME_MIN,
  INDIAN_PHONE_PATTERN,
  isBookingDuration,
  isValidIsoDate,
  MEMBERSHIP_TIERS,
  normalizeBookingCode,
  normalizePhone,
  REASON_MAX,
  SLOT_STEP_HOURS,
  UNIT_STATUSES,
  UNIT_TYPES,
} from "@scottish/shared";
import { z } from "zod";

/**
 * Request schemas. Objects are strict (unknown fields are rejected), free text
 * is sanitized, and phones are normalized to 10 digits before validation.
 */

const HTML_TAG = /<[^>]*>/g;
// Control characters and stray angle brackets never belong in names, reasons or descriptions.
const UNSAFE_TEXT = /[\u0000-\u001f\u007f<>]/g;

export function sanitizeText(value: string): string {
  return value.replace(HTML_TAG, "").replace(UNSAFE_TEXT, "").replace(/\s+/g, " ").trim();
}

const text = (min: number, max: number, label: string) =>
  z
    .string()
    .transform(sanitizeText)
    .pipe(
      z
        .string()
        .min(min, { error: `${label} must be at least ${min} characters` })
        .max(max, { error: `${label} must be at most ${max} characters` }),
    );

const phone = z
  .string()
  .refine((value) => INDIAN_PHONE_PATTERN.test(value.trim()), {
    error: "phone must be a 10-digit Indian mobile number, optionally prefixed with +91",
  })
  .transform((value) => normalizePhone(value) ?? value);

const isoDate = z.string().refine(isValidIsoDate, { error: "must be a YYYY-MM-DD date" });
const objectIdString = z.string().regex(/^[a-f\d]{24}$/i, { error: "must be a valid id" });
const hour = z.number().int().min(0).max(23);
/** Slot start: a clock hour in half-hour steps, 0 to 23.5. */
const slotHour = z.number().min(0).max(23.5).multipleOf(SLOT_STEP_HOURS, { error: "startHour must be on the hour or half hour" });
const bookingDuration = z
  .number()
  .refine(isBookingDuration, { error: `durationHours must be one of ${BOOKING_DURATIONS.join(", ")}` });
const queryInt = (min: number, max: number) => z.coerce.number().int().min(min).max(max);

// ---------- Bookings ----------

export const createBookingSchema = z.strictObject({
  unitId: objectIdString,
  businessDate: isoDate,
  startHour: slotHour,
  durationHours: bookingDuration.optional(),
  customerName: text(CUSTOMER_NAME_MIN, CUSTOMER_NAME_MAX, "customerName"),
  customerPhone: phone,
});

/** "sc-4821", "SC4821" and "4821" are all accepted and normalized to "SC-4821". */
export const bookingCodeSchema = z
  .string()
  .max(12)
  .transform(normalizeBookingCode)
  .refine((value) => BOOKING_CODE_PATTERN.test(value), { error: "Enter the booking code, like SC-4821" });

export const bookingLookupQuerySchema = z.strictObject({ phone, code: bookingCodeSchema });

export const rejectBookingSchema = z.strictObject({
  reason: z.string().transform(sanitizeText).pipe(z.string().max(REASON_MAX)).optional(),
});

export const listBookingsQuerySchema = z.strictObject({
  status: z.enum(BOOKING_STATUSES).optional(),
  type: z.enum(UNIT_TYPES).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  search: z.string().transform(sanitizeText).pipe(z.string().max(60)).optional(),
  page: queryInt(1, 10_000).optional(),
  pageSize: queryInt(1, 100).optional(),
  sort: z.enum(BOOKING_SORT_FIELDS).optional(),
  order: z.enum(["asc", "desc"]).optional(),
});

// ---------- Availability ----------

export const availabilityQuerySchema = z.strictObject({
  type: z.enum(UNIT_TYPES),
  date: isoDate,
});

// ---------- Units ----------

export const createUnitSchema = z.strictObject({
  name: text(1, 40, "name"),
  type: z.enum(UNIT_TYPES),
  isActive: z.boolean().optional(),
});

export const updateUnitSchema = z.strictObject({
  name: text(1, 40, "name").optional(),
  isActive: z.boolean().optional(),
});

export const updateUnitStatusSchema = z
  .strictObject({
    status: z.enum(UNIT_STATUSES),
    busyUntil: z.iso.datetime({ offset: true }).optional(),
  })
  .refine((value) => value.status !== "busy" || value.busyUntil !== undefined, {
    error: "busyUntil is required when status is busy",
    path: ["busyUntil"],
  });

// ---------- Blocked slots ----------

export const createBlockedSlotSchema = z.strictObject({
  unitId: objectIdString,
  businessDate: isoDate,
  startHour: slotHour,
  reason: text(2, REASON_MAX, "reason"),
});

export const updateBlockedSlotSchema = z.strictObject({ reason: text(2, REASON_MAX, "reason") });

export const listBlockedSlotsQuerySchema = z.strictObject({
  date: isoDate.optional(),
  unitId: objectIdString.optional(),
});

// ---------- Settings ----------

const rupees = z.number().finite().min(0).max(100_000).multipleOf(0.01);
const httpsUrl = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((value) => value === "" || /^https:\/\/[^\s<>"]+$/.test(value), { error: "must be an https:// link" });
/** Only Google Maps may be embedded in the location iframe. */
const mapEmbed = z
  .string()
  .trim()
  .max(1000)
  .refine((value) => value === "" || /^https:\/\/(www\.)?google\.[a-z.]+\/maps\/embed[^\s<>"]*$/.test(value), {
    error: "must be a Google Maps embed link (https://www.google.com/maps/embed?...)",
  });
const optionalPhone = z
  .string()
  .trim()
  .refine((value) => value === "" || INDIAN_PHONE_PATTERN.test(value), { error: "must be a 10-digit Indian mobile number" })
  .transform((value) => (value === "" ? "" : (normalizePhone(value) ?? value)));

/** An image reference: an https URL, a site path, or empty. */
const imageRef = z
  .string()
  .trim()
  .max(500)
  .regex(/^(https:\/\/[^\s<>"]+|\/[^\s<>"]*)?$/, { error: "imageUrl must be an https URL or a path starting with /" });

export const updateSettingsSchema = z.strictObject({
  arenaName: text(2, 60, "arenaName").optional(),
  membershipSubtitle: text(2, 60, "membershipSubtitle").optional(),
  openHour: hour.optional(),
  closeHour: hour.optional(),
  bookingWindowDays: z.number().int().min(1).max(14).optional(),
  hourlyRates: z.strictObject(Object.fromEntries(UNIT_TYPES.map((type) => [type, rupees.nullable().optional()])) as Record<(typeof UNIT_TYPES)[number], z.ZodOptional<z.ZodNullable<typeof rupees>>>).optional(),
  gameImages: z.strictObject(Object.fromEntries(UNIT_TYPES.map((type) => [type, imageRef.optional()])) as Record<(typeof UNIT_TYPES)[number], z.ZodOptional<typeof imageRef>>).optional(),
  onlinePaymentEnabled: z.boolean().optional(),
  contact: z
    .strictObject({
      address: z.string().transform(sanitizeText).pipe(z.string().max(200)).optional(),
      phone: optionalPhone.optional(),
      whatsapp: optionalPhone.optional(),
      instagram: z
        .string()
        .trim()
        .transform((value) => value.replace(/^@/, "").replace(/^https?:\/\/(www\.)?instagram\.com\//, "").replace(/\/$/, ""))
        .pipe(z.string().regex(/^[A-Za-z0-9._]{0,30}$/, { error: "instagram must be a handle like scottish.club" }))
        .optional(),
      mapLink: httpsUrl(500).optional(),
      mapEmbedUrl: mapEmbed.optional(),
      whatsappCommunityUrl: httpsUrl(300).optional(),
    })
    .optional(),
});

// ---------- Payments ----------

const razorpayId = (prefix: string) => z.string().trim().regex(new RegExp(`^${prefix}_[A-Za-z0-9]{6,40}$`), { error: `must be a Razorpay ${prefix}_ id` });

export const verifyPaymentSchema = z.strictObject({
  bookingId: objectIdString,
  razorpayOrderId: razorpayId("order"),
  razorpayPaymentId: razorpayId("pay"),
  razorpaySignature: z.string().trim().regex(/^[a-f0-9]{64}$/, { error: "invalid signature" }),
});

export const releasePaymentSchema = z.strictObject({
  bookingId: objectIdString,
  razorpayOrderId: razorpayId("order"),
});

export const customerPhoneSchema = phone;

// ---------- Display content: membership and offers ----------

const membershipFields = {
  name: text(2, 40, "name"),
  tier: z.enum(MEMBERSHIP_TIERS).optional(),
  tierColor: z
    .string()
    .trim()
    .regex(/^(#[0-9a-fA-F]{6})?$/, { error: "tierColor must be a colour like #C9A227" })
    .optional(),
  price: z.number().finite().min(0).max(1_000_000).multipleOf(0.01),
  duration: text(1, 30, "duration"),
  benefits: z.array(text(1, 80, "benefit")).max(12),
  isVisible: z.boolean().optional(),
};
export const createMembershipSchema = z.strictObject(membershipFields);
export const updateMembershipSchema = z.strictObject(membershipFields).partial();

const shortText = (max: number) => z.string().transform(sanitizeText).pipe(z.string().max(max));

const offerFields = {
  title: text(2, 60, "title"),
  tag: shortText(24).optional(),
  value: text(1, 16, "value"),
  valueLabel: shortText(16).optional(),
  games: z
    .array(z.enum(UNIT_TYPES))
    .max(UNIT_TYPES.length)
    .transform((games) => [...new Set(games)])
    .optional(),
  timeText: shortText(40).optional(),
  validTill: isoDate.nullable().optional(),
  imageUrl: imageRef.optional(),
  isVisible: z.boolean().optional(),
};
export const createOfferSchema = z.strictObject(offerFields);
export const updateOfferSchema = z.strictObject(offerFields).partial();

export const reorderSchema = z.strictObject({ ids: z.array(objectIdString).max(500) });

// ---------- Auth and dashboard ----------

export const loginSchema = z.strictObject({
  email: z.string().trim().toLowerCase().pipe(z.email()),
  password: z.string().min(8).max(128),
});

export const daysQuerySchema = z.strictObject({ days: queryInt(1, 90).optional() });
export const emptyQuerySchema = z.strictObject({});

export const liveQuerySchema = z.strictObject({ since: z.iso.datetime({ offset: true }).optional() });

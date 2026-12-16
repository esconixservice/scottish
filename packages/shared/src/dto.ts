import type { BookingSource, BookingStatus, MembershipTier, PaymentStatus, SlotState, UnitStatus, UnitType } from "./enums";

/** "YYYY-MM-DD" business date in Asia/Kolkata. */
export type IsoDate = string;
/** ISO 8601 timestamp. */
export type IsoDateTime = string;

// ---------- Units ----------

export interface UnitDto {
  id: string;
  name: string;
  type: UnitType;
  status: UnitStatus;
  busyUntil: IsoDateTime | null;
  isActive: boolean;
}

export interface CreateUnitInput {
  name: string;
  type: UnitType;
  isActive?: boolean;
}

export interface UpdateUnitInput {
  name?: string;
  isActive?: boolean;
}

export interface UpdateUnitStatusInput {
  status: UnitStatus;
  /** Required when status is "busy". */
  busyUntil?: IsoDateTime;
}

export interface UnitAvailabilitySummary {
  total: number;
  free: number;
  /** Earliest moment a unit of this type frees up. Present when `free` is 0. */
  nextFreeAt?: IsoDateTime;
}

export type UnitsSummaryDto = Record<UnitType, UnitAvailabilitySummary>;

// ---------- Games (the /book picker) ----------

/**
 * One game type as the "What are you playing?" page shows it. The slug is the
 * game type itself (/book/snooker), so it is unique by construction.
 */
export interface GameDto {
  slug: UnitType;
  name: string;
  /** "table" or "station". */
  unitNoun: string;
  /** Rupees per hour, or null when the admin hasn't set a rate. */
  ratePerHour: number | null;
  /** Admin-chosen card photo (https URL or /path), or empty for the built-in look. */
  imageUrl: string;
  /** Active units of this type (including ones under maintenance). */
  unitCount: number;
  /** Units free right now. */
  freeNowCount: number;
}

// ---------- Availability ----------

export interface SlotDto {
  startHour: number;
  startsAt: IsoDateTime;
  endsAt: IsoDateTime;
  state: SlotState;
}

export interface UnitSlotsDto {
  unit: UnitDto;
  slots: SlotDto[];
}

export interface AvailabilityDto {
  type: UnitType;
  date: IsoDate;
  hours: number[];
  units: UnitSlotsDto[];
  generatedAt: IsoDateTime;
}

// ---------- Bookings ----------

export interface BookingPaymentDto {
  status: PaymentStatus;
  razorpayOrderId: string;
  razorpayPaymentId: string | null;
  /** Amount charged, in paise (Razorpay's unit). */
  amountPaise: number;
  paidAt: IsoDateTime | null;
}

export interface BookingDto {
  id: string;
  /** Short code the customer quotes and uses to look the booking up: "SC-4821". */
  code: string;
  unitId: string;
  unitName: string;
  unitType: UnitType;
  businessDate: IsoDate;
  startHour: number;
  durationHours: number;
  startsAt: IsoDateTime;
  endsAt: IsoDateTime;
  customerName: string;
  customerPhone: string;
  /** Hourly rate snapshotted by the server at booking time; null when the rate was unset. */
  pricePerHour: number | null;
  /** Price in rupees: the rate for 1 hour, half the rate for 30 minutes. Always computed on the server. */
  amount: number | null;
  status: BookingStatus;
  source: BookingSource;
  rejectionReason: string | null;
  confirmedAt: IsoDateTime | null;
  /** When an `awaiting_payment` booking releases its slot. Null for every other status. */
  holdExpiresAt: IsoDateTime | null;
  /** Present when the booking was paid (or is being paid) online. */
  payment: BookingPaymentDto | null;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export interface CreateBookingInput {
  unitId: string;
  businessDate: IsoDate;
  /** Clock hour the booking starts at; may end in .5 (20.5 = 8:30 PM). */
  startHour: number;
  /** 0.5 or 1. Defaults to 1 when omitted. */
  durationHours?: number;
  customerName: string;
  customerPhone: string;
}

/** What the browser needs to open Razorpay Checkout. Never contains the key secret. */
export interface CheckoutDto {
  keyId: string;
  orderId: string;
  amountPaise: number;
  currency: "INR";
  bookingId: string;
  /** The slot is released at this instant unless payment has been verified. */
  expiresAt: IsoDateTime;
  businessName: string;
  description: string;
  prefill: { name: string; contact: string };
}

export interface CreateBookingResponse {
  booking: BookingDto;
  /** Present when online payment is on: open Razorpay Checkout with it. */
  checkout: CheckoutDto | null;
}

export interface VerifyPaymentInput {
  bookingId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}

/** Sent when the customer closes Checkout or the payment fails, to free the slot at once. */
export interface ReleasePaymentInput {
  bookingId: string;
  razorpayOrderId: string;
}

export interface CancelBookingInput {
  /** Required for customers; admins cancel with their session instead. */
  phone?: string;
}

export interface RejectBookingInput {
  reason?: string;
}

export const BOOKING_SORT_FIELDS = ["createdAt", "businessDate", "startHour", "customerName", "status"] as const;
export type BookingSortField = (typeof BOOKING_SORT_FIELDS)[number];

export interface BookingListQuery {
  status?: BookingStatus;
  type?: UnitType;
  from?: IsoDate;
  to?: IsoDate;
  search?: string;
  page?: number;
  pageSize?: number;
  sort?: BookingSortField;
  order?: "asc" | "desc";
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

// ---------- Blocked slots ----------

export interface BlockedSlotDto {
  id: string;
  unitId: string;
  unitName: string;
  businessDate: IsoDate;
  startHour: number;
  reason: string;
  createdAt: IsoDateTime;
}

export interface CreateBlockedSlotInput {
  unitId: string;
  businessDate: IsoDate;
  startHour: number;
  reason: string;
}

export interface UpdateBlockedSlotInput {
  reason: string;
}

// ---------- Settings ----------

export interface OperatingHours {
  /** Opening hour, 0 to 23, Asia/Kolkata. */
  openHour: number;
  /** Closing hour, 0 to 23. Less than or equal to openHour means the session runs past midnight. */
  closeHour: number;
  slotDurationHours: number;
}

/** Hourly rate per game, in rupees. Null until the admin sets it. */
export type HourlyRates = Record<UnitType, number | null>;

/** Card photo per game for the /book picker: an https URL or /path, empty for the built-in look. */
export type GameImages = Record<UnitType, string>;

export interface ContactDetails {
  address: string;
  /** 10-digit Indian mobile, or empty. */
  phone: string;
  /** 10-digit WhatsApp number, or empty. */
  whatsapp: string;
  /** Instagram handle without the @, or empty. */
  instagram: string;
  /** Link that opens the club in Google Maps, or empty. */
  mapLink: string;
  /** Google Maps embed URL for the location section. Empty derives one from the address. */
  mapEmbedUrl: string;
  /** Optional WhatsApp community invite shown after booking. */
  whatsappCommunityUrl: string;
}

export interface SettingsDto extends OperatingHours {
  arenaName: string;
  bookingWindowDays: number;
  hourlyRates: HourlyRates;
  gameImages: GameImages;
  /** Admin toggle. On: customers pay with Razorpay and bookings confirm automatically. */
  onlinePaymentEnabled: boolean;
  contact: ContactDetails;
  /** Subtitle on the home page's Membership card. */
  membershipSubtitle: string;
}

/** Admin view of settings, plus facts about the server's payment configuration. */
export interface AdminSettingsDto extends SettingsDto {
  /** RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are set. Online payment can't be turned on without them. */
  paymentsConfigured: boolean;
  /** RAZORPAY_WEBHOOK_SECRET is set. */
  webhookConfigured: boolean;
  /** "test" for rzp_test_ keys, "live" for rzp_live_ keys, null when unset. */
  paymentsMode: "test" | "live" | null;
}

export interface PublicSettingsDto extends SettingsDto {
  timeZone: string;
}

export interface UpdateSettingsInput {
  arenaName?: string;
  openHour?: number;
  closeHour?: number;
  bookingWindowDays?: number;
  hourlyRates?: Partial<HourlyRates>;
  gameImages?: Partial<GameImages>;
  onlinePaymentEnabled?: boolean;
  contact?: Partial<ContactDetails>;
  membershipSubtitle?: string;
}

// ---------- Membership and offers (display only) ----------

export interface MembershipPlanDto {
  id: string;
  name: string;
  /** Card look: metallic silver, gold, or `tierColor` for custom. */
  tier: MembershipTier;
  /** Hex colour (#RRGGBB) used when tier is "custom"; empty otherwise. */
  tierColor: string;
  /** Display price in rupees. */
  price: number;
  /** Free text: "1 month", "3 months", "Per year". */
  duration: string;
  benefits: string[];
  isVisible: boolean;
  sortOrder: number;
}
export type PublicMembershipPlanDto = Omit<MembershipPlanDto, "isVisible">;
export interface UpsertMembershipPlanInput {
  name: string;
  tier?: MembershipTier;
  tierColor?: string;
  price: number;
  duration: string;
  benefits: string[];
  isVisible?: boolean;
}

export interface OfferDto {
  id: string;
  /** Small chip above the offer: "STUDENT SPECIAL". */
  tag: string;
  /** Name of the offer, used in the admin list and as the card's accessible name. */
  title: string;
  /** The big text: "FLAT 25%". */
  value: string;
  /** Shown beside the value: "OFF". */
  valueLabel: string;
  /** Games the offer applies to; empty means every game. */
  games: UnitType[];
  /** "11 AM – 5 PM, Mon–Fri". */
  timeText: string;
  /** Last day the offer runs (IST). Hidden from the public site after it. Null = no end date. */
  validTill: IsoDate | null;
  imageUrl: string;
  isVisible: boolean;
  sortOrder: number;
}
export type PublicOfferDto = Omit<OfferDto, "isVisible">;
export interface UpsertOfferInput {
  title: string;
  tag?: string;
  value: string;
  valueLabel?: string;
  games?: UnitType[];
  timeText?: string;
  validTill?: IsoDate | null;
  imageUrl?: string;
  isVisible?: boolean;
}

/** New order of a display-only list: every id, top to bottom. */
export interface ReorderInput {
  ids: string[];
}

/** Signed parameters for one direct browser upload to Cloudinary. Never contains the API secret. */
export interface UploadSignatureDto {
  cloudName: string;
  apiKey: string;
  timestamp: number;
  signature: string;
  folder: string;
  /** POST the file here as multipart form data with the fields above. */
  uploadUrl: string;
}

// ---------- Auth ----------

export interface AdminDto {
  id: string;
  email: string;
  name: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  /** Seconds until the token expires. */
  expiresIn: number;
  admin: AdminDto;
}

// ---------- Dashboard ----------

export interface DashboardStatsDto {
  todayBookings: number;
  pendingCount: number;
  confirmedToday: number;
  unitsInUse: number;
  totalUnits: number;
  estimatedBookingValueToday: number | null;
  unpricedConfirmedToday: number;
  /** Money received through Razorpay for today's session, in rupees. */
  paidOnlineToday: number;
}

export interface DailyEstimatedSalesDto {
  date: IsoDate;
  /** Null means at least one confirmed booking on this date has no saved price. */
  estimatedBookingValue: number | null;
  bookingCount: number;
  missingEstimateCount: number;
}

export interface BookingsPerDayPoint {
  date: IsoDate;
  total: number;
  confirmed: number;
  pending: number;
}

export interface PeakHourPoint {
  hour: number;
  count: number;
}

export interface UsageByTypePoint {
  type: UnitType;
  count: number;
}

export interface StatusSplitPoint {
  status: BookingStatus;
  count: number;
}

// ---------- Errors ----------

export interface ApiErrorBody {
  statusCode: number;
  error: string;
  message: string;
  details?: string[];
  path: string;
  timestamp: IsoDateTime;
}

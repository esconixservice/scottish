import "server-only";

import {
  type BookingDto,
  type BookingListQuery,
  type BookingSource,
  type BookingStatus,
  bookingPrice,
  businessDateOf,
  coveredStartHours,
  type CreateBookingInput,
  DEFAULT_BOOKING_DURATION,
  diffDays,
  fitsInSession,
  HOUR_MS,
  isBookingDuration,
  isOperatingSlot,
  isSlotPast,
  maskPhone,
  type Paginated,
  PAYMENT_HOLD_MINUTES,
  slotCells,
  slotStart,
  UNIT_TYPE_LABELS,
} from "@scottish/shared";
import type { FilterQuery, SortOrder, Types } from "mongoose";
import { now } from "../clock";
import { badRequest, conflict, isDuplicateKeyError, notFound } from "../http";
import { bumpLive } from "../live";
import { type Booking, BookingModel, type BookingRecord, BlockedSlotModel } from "../models";
import { recordAdminBookingNotification, scheduleNewBookingNotification, updateBookingNotificationStatus } from "./admin-notifications";
import { getSettings } from "./settings";
import { effectiveStatus, getUnit, unitNames } from "./units";

export const SLOT_TAKEN_MESSAGE = "Sorry, someone just booked this slot. Please pick another time.";
/** Admins may log walk-ins and phone bookings further ahead than customers. */
const ADMIN_BOOKING_DAYS_AHEAD = 30;
const CUSTOMER_HISTORY_LIMIT = 20;
const MINUTE_MS = 60_000;
/** Razorpay's smallest charge is ₹1. */
export const MIN_ONLINE_AMOUNT = 1;

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function toBookingDto(booking: BookingRecord, unitName: string): BookingDto {
  return {
    id: String(booking._id),
    code: booking.code ?? "",
    unitId: String(booking.unitId),
    unitName,
    unitType: booking.unitType,
    businessDate: booking.businessDate,
    startHour: booking.startHour,
    durationHours: booking.durationHours,
    startsAt: booking.startsAt.toISOString(),
    endsAt: new Date(booking.startsAt.getTime() + booking.durationHours * HOUR_MS).toISOString(),
    customerName: booking.customerName,
    customerPhone: booking.customerPhone,
    pricePerHour: booking.pricePerHour ?? null,
    amount: booking.amount ?? null,
    status: booking.status,
    source: booking.source,
    rejectionReason: booking.rejectionReason ?? null,
    confirmedAt: booking.confirmedAt ? booking.confirmedAt.toISOString() : null,
    holdExpiresAt: booking.status === "awaiting_payment" && booking.holdExpiresAt ? booking.holdExpiresAt.toISOString() : null,
    payment: booking.payment
      ? {
          status: booking.payment.status,
          razorpayOrderId: booking.payment.razorpayOrderId,
          razorpayPaymentId: booking.payment.razorpayPaymentId ?? null,
          amountPaise: booking.payment.amountPaise,
          paidAt: booking.payment.paidAt ? booking.payment.paidAt.toISOString() : null,
        }
      : null,
    createdAt: booking.createdAt.toISOString(),
    updatedAt: booking.updatedAt.toISOString(),
  };
}

export async function withNames(rows: BookingRecord[]): Promise<BookingDto[]> {
  const names = await unitNames();
  return rows.map((row) => toBookingDto(row, names.get(String(row.unitId)) ?? "Removed unit"));
}

export async function withName(row: BookingRecord): Promise<BookingDto> {
  const [dto] = await withNames([row]);
  return dto as BookingDto;
}

// ---------- Payment holds ----------

/**
 * Marks lapsed payment holds as expired. Availability already ignores them, so
 * correctness never depends on this running; it runs right before every insert
 * (so the unique index doesn't see a stale hold), on availability reads
 * (throttled), and from the /api/cron/expire-holds job.
 */
export async function sweepExpiredHolds(scope: { unitId?: Types.ObjectId | string; businessDate?: string } = {}): Promise<number> {
  const result = await BookingModel.updateMany(
    { status: "awaiting_payment", holdExpiresAt: { $lte: now() }, ...scope },
    { $set: { status: "expired" } },
  ).exec();
  if (result.modifiedCount > 0) await bumpLive();
  return result.modifiedCount;
}

const SWEEP_INTERVAL_MS = 15_000;
let lastSweep = 0;

/** Throttled per-instance sweep for read paths. */
export async function sweepExpiredHoldsThrottled(): Promise<void> {
  const time = Date.now();
  if (time - lastSweep < SWEEP_INTERVAL_MS) return;
  lastSweep = time;
  await sweepExpiredHolds();
}

/** Mongo filter for bookings that currently occupy their slot (lapsed holds excluded). */
export function occupyingFilter(at: Date): FilterQuery<Booking> {
  return {
    $or: [
      { status: { $in: ["pending", "confirmed"] } },
      { status: "awaiting_payment", holdExpiresAt: { $gt: at } },
    ],
  };
}

// ---------- Create ----------

export interface CreateOptions {
  /** awaiting_payment: hold the slot while the customer pays online. */
  awaitPayment?: boolean;
}

/**
 * Validates and inserts a booking. Status is decided here, never by the client:
 * walk-ins are confirmed, online bookings wait for payment or for an admin.
 * The price is always computed from the server's rates.
 */
export async function createBooking(input: CreateBookingInput, source: BookingSource, options: CreateOptions = {}): Promise<BookingDto> {
  const at = now();
  const settings = await getSettings();
  const unit = await getUnit(input.unitId);

  if (!unit.isActive) throw badRequest("This table is not open for booking");
  const unitStatus = effectiveStatus(unit, at);
  if (unitStatus === "maintenance") throw conflict(`${unit.name} is under maintenance`);
  const durationHours = input.durationHours ?? DEFAULT_BOOKING_DURATION;
  if (!isBookingDuration(durationHours)) throw badRequest("Bookings can be 30 minutes or 1 hour");
  if (!isOperatingSlot(input.startHour, settings)) throw badRequest("That time is outside opening hours");
  if (!fitsInSession(input.startHour, durationHours, settings)) {
    throw badRequest("That booking would run past closing time. Pick an earlier slot or 30 minutes.");
  }

  const dayOffset = diffDays(businessDateOf(at, settings), input.businessDate);
  const maxOffset = source === "online" ? settings.bookingWindowDays - 1 : ADMIN_BOOKING_DAYS_AHEAD;
  if (dayOffset < 0 || dayOffset > maxOffset) {
    throw badRequest(
      source === "online"
        ? `Bookings are open for the next ${settings.bookingWindowDays} day(s) only`
        : `Walk-in bookings can be made up to ${ADMIN_BOOKING_DAYS_AHEAD} days ahead`,
    );
  }

  const startsAt = slotStart(input.businessDate, input.startHour, settings);
  const pricePerHour = settings.hourlyRates[unit.type] ?? null;
  const amount = bookingPrice(pricePerHour, durationHours);
  if (options.awaitPayment && (amount === null || amount < MIN_ONLINE_AMOUNT)) {
    throw badRequest(`Online booking for ${UNIT_TYPE_LABELS[unit.type]} opens once the club sets its rate. Please call us to book.`);
  }
  if (isSlotPast(startsAt, at)) throw badRequest("This slot has already started");
  if (unitStatus === "busy" && unit.busyUntil && unit.busyUntil > startsAt) {
    throw conflict(`${unit.name} is in use at that time`);
  }
  const blocked = await BlockedSlotModel.exists({
    unitId: unit._id,
    businessDate: input.businessDate,
    startHour: { $in: coveredStartHours(input.startHour, durationHours) },
  }).exec();
  if (blocked) throw conflict("This slot is not available");

  // A lapsed payment hold still counts for the unique index until it is swept.
  await sweepExpiredHolds({ unitId: unit._id, businessDate: input.businessDate });

  const status: BookingStatus = source === "walk-in" ? "confirmed" : options.awaitPayment ? "awaiting_payment" : "pending";
  let created: BookingRecord;
  try {
    const doc = await BookingModel.create({
      unitId: unit._id,
      unitType: unit.type,
      businessDate: input.businessDate,
      startHour: input.startHour,
      durationHours,
      cells: slotCells(input.startHour, durationHours),
      startsAt,
      customerName: input.customerName,
      customerPhone: input.customerPhone,
      pricePerHour,
      amount,
      status,
      source,
      confirmedAt: status === "confirmed" ? at : null,
      holdExpiresAt: status === "awaiting_payment" ? new Date(at.getTime() + PAYMENT_HOLD_MINUTES * MINUTE_MS) : null,
    });
    created = doc.toObject<BookingRecord>();
  } catch (error) {
    if (isDuplicateKeyError(error)) throw conflict(SLOT_TAKEN_MESSAGE);
    throw error;
  }

  const dto = toBookingDto(created, unit.name);
  console.log(`Booking ${dto.id} created (${source}, ${status}) for ${maskPhone(dto.customerPhone)}`);
  // Unpaid holds are not worth an admin's attention; they are announced once paid.
  if (status !== "awaiting_payment") await announceBooking(dto);
  await bumpLive();
  return dto;
}

/** Admin notification (bell, toast and device push). Never fails the booking itself. */
export async function announceBooking(dto: BookingDto): Promise<void> {
  try {
    if (await recordAdminBookingNotification(dto)) scheduleNewBookingNotification(dto);
  } catch (error) {
    console.error(`Could not create admin notification for booking ${dto.id}`, error);
  }
}

// ---------- Read ----------

export async function listBookings(query: BookingListQuery): Promise<Paginated<BookingDto>> {
  await sweepExpiredHoldsThrottled();
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 20;
  const filter: FilterQuery<Booking> = {};
  if (query.status) filter.status = query.status;
  if (query.type) filter.unitType = query.type;
  if (query.from || query.to) {
    filter.businessDate = {
      ...(query.from ? { $gte: query.from } : {}),
      ...(query.to ? { $lte: query.to } : {}),
    };
  }
  if (query.search) {
    const digits = query.search.replace(/\D/g, "");
    const or: FilterQuery<Booking>[] = [{ customerName: { $regex: escapeRegex(query.search), $options: "i" } }];
    if (digits.length >= 3) or.push({ customerPhone: { $regex: escapeRegex(digits.slice(-10)) } });
    // "SC-4821", "sc4821" or just "4821" finds the booking code too.
    if (/^\s*(sc)?-?\s*\d{4}\s*$/i.test(query.search)) or.push({ code: `SC-${digits}` });
    filter.$or = or;
  }

  const direction: SortOrder = query.order === "asc" ? 1 : -1;
  const sortField = query.sort ?? "createdAt";
  const sort: Record<string, SortOrder> =
    sortField === "businessDate"
      ? { businessDate: direction, startsAt: direction }
      : { [sortField]: direction, _id: direction };

  const [total, rows] = await Promise.all([
    BookingModel.countDocuments(filter).exec(),
    BookingModel.find(filter)
      .sort(sort)
      .skip((page - 1) * pageSize)
      .limit(pageSize)
      .lean<BookingRecord[]>()
      .exec(),
  ]);

  return {
    items: await withNames(rows),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

/** One booking for the device that made it: the booking code must match. */
export async function bookingForCustomer(id: string, code: string): Promise<BookingDto> {
  const booking = await BookingModel.findById(id).lean<BookingRecord>().exec();
  if (!booking || booking.code !== code) throw notFound("Booking not found");
  return withName(booking);
}

/** "Find a booking": only bookings whose phone AND code both match. */
export async function lookupBookings(phone: string, code: string): Promise<BookingDto[]> {
  const rows = await BookingModel.find({ customerPhone: phone, code }).sort({ startsAt: -1 }).limit(CUSTOMER_HISTORY_LIMIT).lean<BookingRecord[]>().exec();
  return withNames(rows);
}

/**
 * Bookings that need an admin toast since `since`: new phone-confirmation
 * requests, and online bookings that were just paid.
 */
export async function newActivitySince(since: Date): Promise<BookingDto[]> {
  const rows = await BookingModel.find({
    $or: [
      { status: "pending", createdAt: { $gt: since } },
      { status: "confirmed", source: "online", "payment.status": "paid", confirmedAt: { $gt: since } },
    ],
  })
    .sort({ updatedAt: 1 })
    .limit(10)
    .lean<BookingRecord[]>()
    .exec();
  return withNames(rows);
}

// ---------- Status changes ----------

/** Atomic status change: only applies when the booking is still in one of `from`. */
export async function transition(
  id: string,
  from: BookingStatus[],
  update: Partial<Pick<Booking, "status" | "confirmedAt" | "rejectionReason">> & Record<string, unknown>,
): Promise<BookingDto> {
  const updated = await BookingModel.findOneAndUpdate({ _id: id, status: { $in: from } }, { $set: update }, { new: true })
    .lean<BookingRecord>()
    .exec();
  if (!updated) {
    const existing = await BookingModel.findById(id, { status: 1 }).lean<BookingRecord>().exec();
    if (!existing) throw notFound("Booking not found");
    throw conflict(`This booking is already ${existing.status.replace("_", " ")}`);
  }
  const dto = await withName(updated);
  await updateBookingNotificationStatus(id, updated.status);
  await bumpLive();
  return dto;
}

/** Admin "Accept" after confirming with the customer by phone (payment off). */
export function confirmBooking(id: string): Promise<BookingDto> {
  return transition(id, ["pending"], { status: "confirmed", confirmedAt: now() });
}

export function rejectBooking(id: string, reason?: string): Promise<BookingDto> {
  return transition(id, ["pending"], { status: "rejected", rejectionReason: reason || null });
}

/**
 * Admins cancel any active booking; customers only their own pending request.
 * Cancelling a paid booking flags it for a manual refund in Razorpay.
 */
/** Admin-only: customers can view their bookings but not change them. A paid booking is flagged for refund. */
export async function cancelBooking(id: string): Promise<BookingDto> {
  const booking = await BookingModel.findById(id, { payment: 1 }).lean<BookingRecord>().exec();
  if (!booking) throw notFound("Booking not found");
  const paid = booking.payment?.status === "paid";
  return transition(id, ["pending", "awaiting_payment", "confirmed"], {
    status: "cancelled",
    ...(paid ? { "payment.status": "refund_required" } : {}),
  });
}

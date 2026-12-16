import "server-only";

import {
  type BookingDto,
  type CheckoutDto,
  type CreateBookingInput,
  type CreateBookingResponse,
  formatShortDate,
  formatSlotRange,
  maskPhone,
  type ReleasePaymentInput,
  toPaise,
  UNIT_TYPE_LABELS,
  type VerifyPaymentInput,
} from "@scottish/shared";
import { now } from "../clock";
import { razorpayEnv } from "../env";
import { badGateway, badRequest, isDuplicateKeyError, notFound, serviceUnavailable, unauthorized } from "../http";
import { bumpLive } from "../live";
import { BookingModel, type BookingRecord, PaymentWebhookEventModel } from "../models";
import { isValidPaymentSignature, isValidWebhookSignature, razorpayClient } from "../razorpay";
import { announceBooking, createBooking, withName } from "./bookings";
import { getSettings, isOnlinePaymentActive } from "./settings";

/**
 * Starts a customer booking. The server decides the flow from its own
 * settings, so a client can never skip payment:
 *   payment on  → awaiting_payment hold (5 min) + Razorpay order → Checkout
 *   payment off → pending request for the admin to confirm by phone
 */
export async function startBooking(input: CreateBookingInput): Promise<CreateBookingResponse> {
  if (!(await isOnlinePaymentActive())) {
    return { booking: await createBooking(input, "online"), checkout: null };
  }

  const env = razorpayEnv();
  const client = razorpayClient();
  if (!env || !client) throw serviceUnavailable("Online payment is not available right now. Please try again shortly.");

  const booking = await createBooking(input, "online", { awaitPayment: true });
  const amountPaise = toPaise(booking.amount ?? 0);

  let orderId: string;
  try {
    const order = await client.createOrder({
      amountPaise,
      receipt: booking.id,
      notes: { bookingId: booking.id, unit: booking.unitName, date: booking.businessDate },
    });
    if (order.amount !== amountPaise) throw new Error(`Razorpay order amount ${order.amount} != ${amountPaise}`);
    orderId = order.id;
  } catch (error) {
    // No order means no way to pay: free the slot straight away.
    console.error(`Razorpay order creation failed for booking ${booking.id}`, error);
    await BookingModel.updateOne({ _id: booking.id, status: "awaiting_payment" }, { $set: { status: "expired" } }).exec();
    await bumpLive();
    throw badGateway("We couldn't start the payment. Please try again.");
  }

  const updated = await BookingModel.findOneAndUpdate(
    { _id: booking.id },
    { $set: { payment: { status: "created", razorpayOrderId: orderId, razorpayPaymentId: null, amountPaise, paidAt: null } } },
    { new: true },
  )
    .lean<BookingRecord>()
    .exec();
  if (!updated) throw notFound("Booking not found");
  const dto = await withName(updated);
  const settings = await getSettings();

  const checkout: CheckoutDto = {
    keyId: env.keyId,
    orderId,
    amountPaise,
    currency: "INR",
    bookingId: dto.id,
    expiresAt: dto.holdExpiresAt ?? new Date(now().getTime()).toISOString(),
    businessName: settings.arenaName,
    description: `${UNIT_TYPE_LABELS[dto.unitType]} · ${dto.unitName} · ${formatShortDate(dto.businessDate)} ${formatSlotRange(dto.startHour, dto.durationHours)}`,
    prefill: { name: dto.customerName, contact: `+91${dto.customerPhone}` },
  };
  return { booking: dto, checkout };
}

export type CaptureOutcome = "confirmed" | "already_confirmed" | "refund_required" | "ignored";

/**
 * Applies a captured payment to its booking. Idempotent: the Checkout
 * callback and the webhook may both arrive, in either order, any number of times.
 * A payment that lands after the hold lapsed still confirms the booking if
 * nobody else took the slot; otherwise it is flagged for a refund.
 */
export async function applyCapturedPayment(
  orderId: string,
  paymentId: string,
  capturedPaise: number | null,
): Promise<{ outcome: CaptureOutcome; booking: BookingDto | null }> {
  const booking = await BookingModel.findOne({ "payment.razorpayOrderId": orderId }).lean<BookingRecord>().exec();
  if (!booking?.payment) return { outcome: "ignored", booking: null };

  if (booking.status === "confirmed" && booking.payment.status === "paid") {
    return { outcome: "already_confirmed", booking: await withName(booking) };
  }
  if (booking.payment.status === "refund_required") {
    return { outcome: "refund_required", booking: await withName(booking) };
  }

  const at = now();
  const paidFields = {
    "payment.razorpayPaymentId": paymentId,
    "payment.paidAt": at,
  };

  // Amount mismatch should be impossible (the order fixes the amount) but never confirm on one.
  if (capturedPaise !== null && capturedPaise !== booking.payment.amountPaise) {
    console.error(`Payment ${paymentId} amount ${capturedPaise} differs from order ${orderId} (${booking.payment.amountPaise})`);
    const flagged = await BookingModel.findOneAndUpdate(
      { _id: booking._id },
      { $set: { ...paidFields, "payment.status": "refund_required" } },
      { new: true },
    )
      .lean<BookingRecord>()
      .exec();
    await bumpLive();
    return { outcome: "refund_required", booking: flagged ? await withName(flagged) : null };
  }

  try {
    const confirmed = await BookingModel.findOneAndUpdate(
      { _id: booking._id, status: { $in: ["awaiting_payment", "expired"] } },
      {
        $set: {
          ...paidFields,
          status: "confirmed",
          confirmedAt: at,
          holdExpiresAt: null,
          "payment.status": "paid",
        },
      },
      { new: true },
    )
      .lean<BookingRecord>()
      .exec();
    if (confirmed) {
      const dto = await withName(confirmed);
      console.log(`Booking ${dto.id} paid and confirmed for ${maskPhone(dto.customerPhone)}`);
      await announceBooking(dto);
      await bumpLive();
      return { outcome: "confirmed", booking: dto };
    }
  } catch (error) {
    // The hold had lapsed and someone else now holds the slot (unique index).
    if (!isDuplicateKeyError(error)) throw error;
  }

  // Paid, but the booking can't be confirmed (slot re-booked, or it was cancelled meanwhile).
  const latest = await BookingModel.findById(booking._id).lean<BookingRecord>().exec();
  if (latest?.status === "confirmed" && latest.payment?.status === "paid") {
    return { outcome: "already_confirmed", booking: await withName(latest) };
  }
  const flagged = await BookingModel.findOneAndUpdate(
    { _id: booking._id },
    { $set: { ...paidFields, "payment.status": "refund_required", ...(latest?.status === "awaiting_payment" ? { status: "expired" } : {}) } },
    { new: true },
  )
    .lean<BookingRecord>()
    .exec();
  console.error(`Payment ${paymentId} for booking ${String(booking._id)} needs a refund: the slot is no longer available`);
  await bumpLive();
  return { outcome: "refund_required", booking: flagged ? await withName(flagged) : null };
}

/** Checkout success callback: verify Razorpay's signature, then confirm. */
export async function verifyPayment(input: VerifyPaymentInput): Promise<{ outcome: CaptureOutcome; booking: BookingDto }> {
  const env = razorpayEnv();
  if (!env) throw serviceUnavailable("Online payment is not configured");
  if (!isValidPaymentSignature(input.razorpayOrderId, input.razorpayPaymentId, input.razorpaySignature, env.keySecret)) {
    throw badRequest("Payment verification failed. If money was deducted, it will be refunded or confirmed shortly.");
  }
  const owned = await BookingModel.exists({ _id: input.bookingId, "payment.razorpayOrderId": input.razorpayOrderId }).exec();
  if (!owned) throw notFound("Booking not found for this payment");

  const result = await applyCapturedPayment(input.razorpayOrderId, input.razorpayPaymentId, null);
  if (!result.booking) throw notFound("Booking not found for this payment");
  return { outcome: result.outcome, booking: result.booking };
}

/**
 * Customer closed Checkout or the payment failed: free the slot now instead of
 * waiting for the hold to lapse. The order id acts as proof of ownership.
 */
export async function releasePayment(input: ReleasePaymentInput): Promise<BookingDto> {
  const released = await BookingModel.findOneAndUpdate(
    { _id: input.bookingId, "payment.razorpayOrderId": input.razorpayOrderId, status: "awaiting_payment" },
    { $set: { status: "expired" } },
    { new: true },
  )
    .lean<BookingRecord>()
    .exec();
  if (released) {
    await bumpLive();
    return withName(released);
  }
  const existing = await BookingModel.findOne({ _id: input.bookingId, "payment.razorpayOrderId": input.razorpayOrderId })
    .lean<BookingRecord>()
    .exec();
  if (!existing) throw notFound("Booking not found");
  // Already confirmed (paid in the meantime) or expired: nothing to release.
  return withName(existing);
}

interface RazorpayWebhookBody {
  event?: string;
  payload?: {
    payment?: { entity?: { id?: string; order_id?: string; amount?: number; status?: string } };
    order?: { entity?: { id?: string } };
  };
}

export interface WebhookResult {
  event: string;
  duplicate: boolean;
  outcome: CaptureOutcome | "released" | "noop";
}

/**
 * Razorpay webhook (backup for the Checkout callback). The signature is checked
 * against the exact raw body. Events are recorded by id so a redelivery is
 * acknowledged without being applied twice; the handlers are idempotent anyway.
 */
export async function handleWebhook(rawBody: string, signature: string | null, eventId: string | null): Promise<WebhookResult> {
  const secret = razorpayEnv()?.webhookSecret;
  if (!secret) throw serviceUnavailable("Webhook secret is not configured");
  if (!signature || !isValidWebhookSignature(rawBody, signature, secret)) throw unauthorized("Invalid webhook signature");

  let body: RazorpayWebhookBody;
  try {
    body = JSON.parse(rawBody) as RazorpayWebhookBody;
  } catch {
    throw badRequest("Webhook body must be JSON");
  }
  const event = body.event ?? "unknown";
  const payment = body.payload?.payment?.entity;
  const orderId = payment?.order_id ?? body.payload?.order?.entity?.id ?? null;

  if (eventId && (await PaymentWebhookEventModel.exists({ eventId }).exec())) {
    return { event, duplicate: true, outcome: "noop" };
  }

  let outcome: WebhookResult["outcome"] = "noop";
  if ((event === "payment.captured" || event === "order.paid") && orderId && payment?.id) {
    outcome = (await applyCapturedPayment(orderId, payment.id, typeof payment.amount === "number" ? payment.amount : null)).outcome;
  } else if (event === "payment.failed" && orderId) {
    const released = await BookingModel.findOneAndUpdate(
      { "payment.razorpayOrderId": orderId, status: "awaiting_payment" },
      { $set: { status: "expired", "payment.status": "failed" } },
    ).exec();
    if (released) {
      await bumpLive();
      outcome = "released";
    }
  }

  if (eventId) {
    try {
      await PaymentWebhookEventModel.create({ eventId, event, orderId });
    } catch (error) {
      if (!isDuplicateKeyError(error)) throw error;
    }
  }
  return { event, duplicate: false, outcome };
}

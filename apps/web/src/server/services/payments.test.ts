import { addDays, businessDateOf, PAYMENT_HOLD_MINUTES } from "@scottish/shared";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { startTestMongo, type TestMongo } from "../../../test/mongo";
import { setClock } from "../clock";
import { connectDb, disconnectDb } from "../db";
import { HttpError } from "../http";
import { BookingModel, DEFAULT_SETTINGS, PaymentWebhookEventModel, UnitModel } from "../models";
import { type CreateOrderParams, setRazorpayClient, signPayment, signWebhook } from "../razorpay";
import { getAvailability } from "./availability";
import { createBooking, sweepExpiredHolds } from "./bookings";
import { handleWebhook, releasePayment, startBooking, verifyPayment } from "./payments";
import { clearSettingsCache, updateSettings } from "./settings";

const KEY_SECRET = "test_key_secret_value";
const WEBHOOK_SECRET = "test_webhook_secret_value";

describe("online payment (Razorpay)", () => {
  let mongo: TestMongo;
  let unitId: string;
  let orders: CreateOrderParams[] = [];
  let orderCounter = 0;
  let failNextOrder = false;
  const realNow = Date.now();
  let clock = new Date(realNow);
  const tomorrow = addDays(businessDateOf(new Date(realNow), DEFAULT_SETTINGS), 1);

  const input = (startHour: number, phone = "9876543210", durationHours = 1) => ({
    unitId,
    businessDate: tomorrow,
    startHour,
    durationHours,
    customerName: "Rahul P",
    customerPhone: phone,
  });

  const caught = async (promise: Promise<unknown>) => promise.then(() => null, (error: unknown) => error as HttpError);
  const advanceMinutes = (minutes: number) => {
    clock = new Date(clock.getTime() + minutes * 60_000);
  };

  beforeAll(async () => {
    process.env.RAZORPAY_KEY_ID = "rzp_test_abcdef123456";
    process.env.RAZORPAY_KEY_SECRET = KEY_SECRET;
    process.env.RAZORPAY_WEBHOOK_SECRET = WEBHOOK_SECRET;
    mongo = await startTestMongo("payments");
    await connectDb(mongo.uri);
    clearSettingsCache();
    unitId = String((await UnitModel.create({ name: "Snooker 1", type: "snooker" }))._id);
    setClock(() => clock);
    setRazorpayClient({
      async createOrder(params) {
        if (failNextOrder) {
          failNextOrder = false;
          throw new Error("Razorpay is down");
        }
        orders.push(params);
        orderCounter += 1;
        return { id: `order_TEST${String(orderCounter).padStart(6, "0")}`, amount: params.amountPaise, currency: "INR" };
      },
    });
    await updateSettings({ hourlyRates: { snooker: 300 }, onlinePaymentEnabled: true });
  });

  beforeEach(() => {
    clock = new Date(realNow);
    orders = [];
  });

  afterEach(async () => {
    await BookingModel.deleteMany({});
    await PaymentWebhookEventModel.deleteMany({});
  });

  afterAll(async () => {
    setClock(null);
    setRazorpayClient(null);
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    await disconnectDb();
    await mongo?.stop();
  });

  it("holds the slot, prices it on the server, and creates a matching order", async () => {
    const { booking, checkout } = await startBooking(input(20, "9876543210", 0.5));
    expect(booking).toMatchObject({ status: "awaiting_payment", amount: 150, pricePerHour: 300 });
    expect(checkout).toMatchObject({ amountPaise: 15_000, currency: "INR", keyId: "rzp_test_abcdef123456", bookingId: booking.id });
    expect(JSON.stringify(checkout)).not.toContain(KEY_SECRET);
    expect(orders).toEqual([expect.objectContaining({ amountPaise: 15_000, receipt: booking.id })]);
    expect(Date.parse(checkout!.expiresAt) - clock.getTime()).toBe(PAYMENT_HOLD_MINUTES * 60_000);

    // A 1-hour booking costs the full hourly rate.
    const hour = await startBooking(input(21));
    expect(hour.checkout?.amountPaise).toBe(30_000);

    const grid = await getAvailability("snooker", tomorrow);
    expect(grid.units[0]!.slots.find((slot) => slot.startHour === 20)?.state).toBe("pending");
  });

  it("blocks a second customer while the hold is live, and frees the slot once it lapses", async () => {
    await startBooking(input(20));
    const blocked = await caught(startBooking(input(20, "9123456789")));
    expect(blocked?.status).toBe(409);

    advanceMinutes(PAYMENT_HOLD_MINUTES + 0.1);
    // Availability ignores the lapsed hold even before any cleanup has run.
    const grid = await getAvailability("snooker", tomorrow);
    expect(grid.units[0]!.slots.find((slot) => slot.startHour === 20)?.state).toBe("available");
    // And a new customer can take it (the lapsed hold is swept before the insert).
    const second = await startBooking(input(20, "9123456789"));
    expect(second.booking.status).toBe("awaiting_payment");
    expect(await BookingModel.countDocuments({ status: "expired" })).toBe(1);
  });

  it("confirms on a valid signature, rejects a forged one, and is idempotent", async () => {
    const { booking, checkout } = await startBooking(input(20));
    const paymentId = "pay_TEST000001";

    const forged = await caught(
      verifyPayment({ bookingId: booking.id, razorpayOrderId: checkout!.orderId, razorpayPaymentId: paymentId, razorpaySignature: "0".repeat(64) }),
    );
    expect(forged?.status).toBe(400);
    expect((await BookingModel.findById(booking.id).lean().exec())?.status).toBe("awaiting_payment");

    const signature = signPayment(checkout!.orderId, paymentId, KEY_SECRET);
    const first = await verifyPayment({ bookingId: booking.id, razorpayOrderId: checkout!.orderId, razorpayPaymentId: paymentId, razorpaySignature: signature });
    expect(first.outcome).toBe("confirmed");
    expect(first.booking).toMatchObject({
      status: "confirmed",
      holdExpiresAt: null,
      payment: { status: "paid", razorpayPaymentId: paymentId, amountPaise: 30_000 },
    });
    expect(first.booking.payment?.paidAt).not.toBeNull();

    const again = await verifyPayment({ bookingId: booking.id, razorpayOrderId: checkout!.orderId, razorpayPaymentId: paymentId, razorpaySignature: signature });
    expect(again.outcome).toBe("already_confirmed");
  });

  it("refuses to verify an order against someone else's booking", async () => {
    const mine = await startBooking(input(20));
    const theirs = await startBooking(input(21, "9123456789"));
    const signature = signPayment(mine.checkout!.orderId, "pay_TEST000002", KEY_SECRET);
    const mismatch = await caught(
      verifyPayment({ bookingId: theirs.booking.id, razorpayOrderId: mine.checkout!.orderId, razorpayPaymentId: "pay_TEST000002", razorpaySignature: signature }),
    );
    expect(mismatch?.status).toBe(404);
  });

  it("releases the slot at once when the customer dismisses checkout", async () => {
    const { booking, checkout } = await startBooking(input(20));
    const released = await releasePayment({ bookingId: booking.id, razorpayOrderId: checkout!.orderId });
    expect(released.status).toBe("expired");
    await expect(startBooking(input(20, "9123456789"))).resolves.toBeTruthy();
  });

  it("frees the slot when Razorpay order creation fails", async () => {
    failNextOrder = true;
    const error = await caught(startBooking(input(20)));
    expect(error?.status).toBe(502);
    expect(await BookingModel.countDocuments({ status: "awaiting_payment" })).toBe(0);
    await expect(startBooking(input(20))).resolves.toBeTruthy();
  });

  it("confirms a late payment if the slot is still free, and flags a refund if it was taken", async () => {
    // Late, but nobody took the slot: still confirmed.
    const late = await startBooking(input(20));
    advanceMinutes(PAYMENT_HOLD_MINUTES + 1);
    await sweepExpiredHolds();
    const lateSig = signPayment(late.checkout!.orderId, "pay_TEST000010", KEY_SECRET);
    const lateResult = await verifyPayment({ bookingId: late.booking.id, razorpayOrderId: late.checkout!.orderId, razorpayPaymentId: "pay_TEST000010", razorpaySignature: lateSig });
    expect(lateResult.outcome).toBe("confirmed");

    // Late, and someone else booked the slot meanwhile: refund required, no double booking.
    const lost = await startBooking(input(22));
    advanceMinutes(PAYMENT_HOLD_MINUTES + 1);
    const winner = await startBooking(input(22, "9123456789"));
    const lostSig = signPayment(lost.checkout!.orderId, "pay_TEST000011", KEY_SECRET);
    const lostResult = await verifyPayment({ bookingId: lost.booking.id, razorpayOrderId: lost.checkout!.orderId, razorpayPaymentId: "pay_TEST000011", razorpaySignature: lostSig });
    expect(lostResult.outcome).toBe("refund_required");
    expect(lostResult.booking).toMatchObject({ status: "expired", payment: { status: "refund_required", razorpayPaymentId: "pay_TEST000011" } });
    expect((await BookingModel.findById(winner.booking.id).lean().exec())?.status).toBe("awaiting_payment");
  });

  it("webhook: verifies the signature, confirms on payment.captured, and ignores redeliveries", async () => {
    const { booking, checkout } = await startBooking(input(20));
    const body = JSON.stringify({
      event: "payment.captured",
      payload: { payment: { entity: { id: "pay_TEST000020", order_id: checkout!.orderId, amount: 30_000, status: "captured" } } },
    });

    const bad = await caught(handleWebhook(body, "f".repeat(64), "evt_1"));
    expect(bad?.status).toBe(401);
    const tampered = await caught(handleWebhook(body.replace("30000", "100"), signWebhook(body, WEBHOOK_SECRET), "evt_1"));
    expect(tampered?.status).toBe(401);

    const signature = signWebhook(body, WEBHOOK_SECRET);
    await expect(handleWebhook(body, signature, "evt_1")).resolves.toMatchObject({ outcome: "confirmed", duplicate: false });
    await expect(handleWebhook(body, signature, "evt_1")).resolves.toMatchObject({ duplicate: true });
    // Same capture under a new event id (or the Checkout callback first): still a no-op.
    await expect(handleWebhook(body, signature, "evt_2")).resolves.toMatchObject({ outcome: "already_confirmed" });
    expect((await BookingModel.findById(booking.id).lean().exec())?.status).toBe("confirmed");
  });

  it("webhook: payment.failed releases the hold", async () => {
    const { booking, checkout } = await startBooking(input(20));
    const body = JSON.stringify({ event: "payment.failed", payload: { payment: { entity: { id: "pay_TEST000030", order_id: checkout!.orderId } } } });
    await expect(handleWebhook(body, signWebhook(body, WEBHOOK_SECRET), "evt_3")).resolves.toMatchObject({ outcome: "released" });
    expect((await BookingModel.findById(booking.id).lean().exec())?.status).toBe("expired");
  });

  it("lets exactly one of many concurrent paid checkouts hold a slot", async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 6 }, (_, index) => startBooking(input(20, `98765432${String(index).padStart(2, "0")}`))),
    );
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(orders).toHaveLength(1);
  });

  it("refuses online payment for a game with no rate, and never needs payment for walk-ins", async () => {
    const ps5 = await UnitModel.create({ name: "PS5 1", type: "ps5" });
    const noRate = await caught(startBooking({ ...input(20), unitId: String(ps5._id) }));
    expect(noRate?.status).toBe(400);
    await expect(createBooking({ ...input(20), unitId: String(ps5._id) }, "walk-in")).resolves.toMatchObject({ status: "confirmed" });
  });

  it("falls back to admin confirmation when the toggle is off", async () => {
    await updateSettings({ onlinePaymentEnabled: false });
    try {
      const result = await startBooking(input(20));
      expect(result.checkout).toBeNull();
      expect(result.booking).toMatchObject({ status: "pending", amount: 300, payment: null });
    } finally {
      await updateSettings({ onlinePaymentEnabled: true });
    }
  });
});

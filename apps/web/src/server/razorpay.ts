import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import Razorpay from "razorpay";
import { type RazorpayEnv, razorpayEnv } from "./env";

/**
 * Server-only Razorpay access. The key secret never leaves this module and is
 * never sent to the browser; the browser only receives the public key id.
 */

export interface RazorpayOrder {
  id: string;
  amount: number;
  currency: string;
  receipt?: string;
}

export interface CreateOrderParams {
  amountPaise: number;
  receipt: string;
  notes: Record<string, string>;
}

export interface RazorpayClient {
  createOrder(params: CreateOrderParams): Promise<RazorpayOrder>;
}

function sdkClient(env: RazorpayEnv): RazorpayClient {
  const sdk = new Razorpay({ key_id: env.keyId, key_secret: env.keySecret });
  return {
    async createOrder({ amountPaise, receipt, notes }) {
      const order = await sdk.orders.create({ amount: amountPaise, currency: "INR", receipt, notes });
      return { id: order.id, amount: Number(order.amount), currency: order.currency, receipt: order.receipt ?? undefined };
    },
  };
}

let override: RazorpayClient | null = null;

/** For tests: replace the SDK with a fake. Pass null to restore. */
export function setRazorpayClient(client: RazorpayClient | null): void {
  override = client;
}

export function razorpayClient(): RazorpayClient | null {
  if (override) return override;
  const env = razorpayEnv();
  return env ? sdkClient(env) : null;
}

function hmacHex(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

function safeEqualHex(expected: string, received: string): boolean {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(received, "utf8");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Checkout success handler: signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export function isValidPaymentSignature(orderId: string, paymentId: string, signature: string, keySecret: string): boolean {
  return safeEqualHex(hmacHex(keySecret, `${orderId}|${paymentId}`), signature);
}

/** Webhook: X-Razorpay-Signature = HMAC_SHA256(raw request body, webhook secret). */
export function isValidWebhookSignature(rawBody: string, signature: string, webhookSecret: string): boolean {
  return safeEqualHex(hmacHex(webhookSecret, rawBody), signature);
}

/** Test helper: the signature Razorpay would send for this order and payment. */
export function signPayment(orderId: string, paymentId: string, keySecret: string): string {
  return hmacHex(keySecret, `${orderId}|${paymentId}`);
}

export function signWebhook(rawBody: string, webhookSecret: string): string {
  return hmacHex(webhookSecret, rawBody);
}

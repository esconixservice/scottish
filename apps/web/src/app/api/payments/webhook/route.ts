import { json, route } from "@/server/http";
import { handleWebhook } from "@/server/services/payments";

// Runs on the Node.js runtime (the default; `export const runtime` is not allowed with cacheComponents).

/**
 * Razorpay webhook (payment.captured, payment.failed, order.paid): a backup
 * for the Checkout callback, e.g. when the customer's phone loses signal
 * after paying. Configure it in Razorpay Dashboard → Webhooks.
 */
export const POST = route(async (request) => {
  const rawBody = await request.text();
  const result = await handleWebhook(rawBody, request.headers.get("x-razorpay-signature"), request.headers.get("x-razorpay-event-id"));
  return json({ ok: true, ...result });
});

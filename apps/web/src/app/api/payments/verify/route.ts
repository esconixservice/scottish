import { json, parseBody, rateLimit, route } from "@/server/http";
import { verifyPayment } from "@/server/services/payments";
import { verifyPaymentSchema } from "@/server/validation";

// Runs on the Node.js runtime (the default; `export const runtime` is not allowed with cacheComponents).

/** Checkout success callback: HMAC-SHA256 signature check, then the booking is confirmed automatically. */
export const POST = route(async (request) => {
  rateLimit(request, "payments:verify", 20);
  return json(await verifyPayment(await parseBody(request, verifyPaymentSchema)));
});

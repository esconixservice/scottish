import { json, parseBody, rateLimit, route } from "@/server/http";
import { releasePayment } from "@/server/services/payments";
import { releasePaymentSchema } from "@/server/validation";

// Runs on the Node.js runtime (the default; `export const runtime` is not allowed with cacheComponents).

/** Customer dismissed Checkout or the payment failed: free the held slot immediately. */
export const POST = route(async (request) => {
  rateLimit(request, "payments:release", 20);
  return json(await releasePayment(await parseBody(request, releasePaymentSchema)));
});

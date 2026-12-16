import { cronSecret } from "@/server/env";
import { json, route, serviceUnavailable, unauthorized } from "@/server/http";
import { sweepExpiredHolds } from "@/server/services/bookings";

/**
 * Vercel Cron (see vercel.json): marks lapsed payment holds as "expired".
 * Housekeeping only: availability already ignores lapsed holds, and every new
 * booking sweeps its own slot first.
 */
export const GET = route(async (request) => {
  const secret = cronSecret();
  if (!secret) throw serviceUnavailable("CRON_SECRET is not set");
  if (request.headers.get("authorization") !== `Bearer ${secret}`) throw unauthorized();
  return json({ expired: await sweepExpiredHolds() });
});

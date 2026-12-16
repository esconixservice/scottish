import "server-only";

/**
 * Server configuration, read lazily so `next build` never needs secrets.
 * Set these in apps/web/.env.local locally and in Vercel → Settings → Environment Variables.
 */
export interface ServerEnv {
  mongodbUri: string;
  jwtSecret: Uint8Array;
  jwtExpiresIn: string;
  isProduction: boolean;
}

let cached: ServerEnv | null = null;

export function serverEnv(): ServerEnv {
  if (cached) return cached;
  const mongodbUri = process.env.MONGODB_URI;
  const secret = process.env.JWT_SECRET;
  if (!mongodbUri) throw new Error("MONGODB_URI is not set");
  if (!secret || secret.length < 32) throw new Error("JWT_SECRET must be at least 32 characters");
  cached = {
    mongodbUri,
    jwtSecret: new TextEncoder().encode(secret),
    jwtExpiresIn: process.env.JWT_EXPIRES_IN || "12h",
    isProduction: process.env.NODE_ENV === "production",
  };
  return cached;
}

/** For tests. */
export function resetServerEnv(): void {
  cached = null;
}

// ---------- Optional integrations ----------

export interface RazorpayEnv {
  keyId: string;
  keySecret: string;
  /** Null when RAZORPAY_WEBHOOK_SECRET is unset: the webhook route then rejects every call. */
  webhookSecret: string | null;
  mode: "test" | "live";
}

/** Razorpay keys, or null when they are not configured (online payment then can't be enabled). */
export function razorpayEnv(): RazorpayEnv | null {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) return null;
  return {
    keyId,
    keySecret,
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || null,
    mode: keyId.startsWith("rzp_live_") ? "live" : "test",
  };
}

export interface CloudinaryEnv {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
  folder: string;
}

/** Cloudinary credentials, or null when unset (admins can still paste image URLs). */
export function cloudinaryEnv(): CloudinaryEnv | null {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
  const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
  const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret, folder: process.env.CLOUDINARY_FOLDER?.trim() || "scottish-club" };
}

/** Shared secret Vercel Cron sends as "Authorization: Bearer <CRON_SECRET>". */
export function cronSecret(): string | null {
  return process.env.CRON_SECRET?.trim() || null;
}

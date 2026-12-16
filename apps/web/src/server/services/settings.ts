import "server-only";

import {
  ARENA_TIME_ZONE,
  type AdminSettingsDto,
  type PublicSettingsDto,
  type SettingsDto,
  slotHours,
  UNIT_TYPES,
  type UpdateSettingsInput,
} from "@scottish/shared";
import { razorpayEnv } from "../env";
import { badRequest } from "../http";
import { bumpLive } from "../live";
import { DEFAULT_CONTACT, DEFAULT_SETTINGS, type Settings, SettingsModel } from "../models";

/** Short per-instance cache; serverless instances don't share memory, so keep it brief. */
const CACHE_MS = 5_000;
let cache: { value: SettingsDto; at: number } | null = null;

function toDto(doc: Settings | null): SettingsDto {
  if (!doc) throw new Error("Settings document could not be loaded");
  const rates = doc.hourlyRates ?? DEFAULT_SETTINGS.hourlyRates;
  const contact = { ...DEFAULT_CONTACT, ...(doc.contact ?? {}) };
  return {
    arenaName: doc.arenaName,
    openHour: doc.openHour,
    closeHour: doc.closeHour,
    slotDurationHours: doc.slotDurationHours,
    bookingWindowDays: doc.bookingWindowDays,
    hourlyRates: Object.fromEntries(UNIT_TYPES.map((type) => [type, rates[type] ?? null])) as SettingsDto["hourlyRates"],
    gameImages: Object.fromEntries(UNIT_TYPES.map((type) => [type, doc.gameImages?.[type] ?? ""])) as SettingsDto["gameImages"],
    onlinePaymentEnabled: doc.onlinePaymentEnabled ?? false,
    membershipSubtitle: doc.membershipSubtitle || DEFAULT_SETTINGS.membershipSubtitle,
    contact: {
      address: contact.address,
      phone: contact.phone,
      whatsapp: contact.whatsapp,
      instagram: contact.instagram,
      mapLink: contact.mapLink,
      mapEmbedUrl: contact.mapEmbedUrl,
      whatsappCommunityUrl: contact.whatsappCommunityUrl,
    },
  };
}

export async function getSettings(): Promise<SettingsDto> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.value;
  const doc = await SettingsModel.findOneAndUpdate(
    { key: DEFAULT_SETTINGS.key },
    { $setOnInsert: { ...DEFAULT_SETTINGS } },
    { upsert: true, new: true, lean: true },
  ).exec();
  cache = { value: toDto(doc), at: Date.now() };
  return cache.value;
}

/**
 * Online payment is effective only when the admin switched it on AND the
 * server has Razorpay keys. Missing keys never strand a customer at checkout.
 */
export async function isOnlinePaymentActive(): Promise<boolean> {
  const settings = await getSettings();
  return settings.onlinePaymentEnabled && razorpayEnv() !== null;
}

export async function getAdminSettings(): Promise<AdminSettingsDto> {
  const settings = await getSettings();
  const razorpay = razorpayEnv();
  return {
    ...settings,
    paymentsConfigured: razorpay !== null,
    webhookConfigured: razorpay?.webhookSecret != null,
    paymentsMode: razorpay?.mode ?? null,
  };
}

export async function getPublicSettings(): Promise<PublicSettingsDto> {
  const settings = await getSettings();
  return {
    ...settings,
    onlinePaymentEnabled: await isOnlinePaymentActive(),
    timeZone: ARENA_TIME_ZONE,
  };
}

export async function updateSettings(input: UpdateSettingsInput): Promise<AdminSettingsDto> {
  const current = await getSettings();
  const next = { ...current, ...input };
  if (slotHours(next).length === 0) {
    throw badRequest("Operating hours must fit at least one 30-minute slot");
  }
  if (input.onlinePaymentEnabled === true && razorpayEnv() === null) {
    throw badRequest("Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to the server environment before turning on online payment");
  }

  // Dotted paths so a partial rates, images or contact update leaves the other fields alone.
  const set: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    if (key === "hourlyRates" || key === "gameImages" || key === "contact") {
      for (const [field, fieldValue] of Object.entries(value as Record<string, unknown>)) {
        if (fieldValue !== undefined) set[`${key}.${field}`] = fieldValue;
      }
    } else {
      set[key] = value;
    }
  }

  const doc = await SettingsModel.findOneAndUpdate(
    { key: DEFAULT_SETTINGS.key },
    { $set: set, $setOnInsert: { key: DEFAULT_SETTINGS.key } },
    { upsert: true, new: true, lean: true, runValidators: true },
  ).exec();
  cache = { value: toDto(doc), at: Date.now() };
  await bumpLive();
  return getAdminSettings();
}

/** For tests and the seed script. */
export function clearSettingsCache(): void {
  cache = null;
}

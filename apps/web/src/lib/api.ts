import type {
  AvailabilityDto,
  BookingDto,
  CreateBookingInput,
  CreateBookingResponse,
  IsoDate,
  PublicMembershipPlanDto,
  PublicOfferDto,
  PublicSettingsDto,
  ReleasePaymentInput,
  UnitType,
  UnitsSummaryDto,
  GameDto,
  VerifyPaymentInput,
} from "@scottish/shared";
import { ApiError, isApiErrorBody } from "./api-error";
import { API_BASE } from "./config";

/** Typed service layer for the public site. Components and hooks only import from here. */

export { ApiError } from "./api-error";

export async function request<T>(path: string, init?: { method?: string; body?: unknown; headers?: Record<string, string> }): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: init?.method ?? "GET",
      headers: {
        Accept: "application/json",
        ...(init?.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...init?.headers,
      },
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "Can't reach Scottish Club right now. Check your connection.");
  }

  const text = await response.text();
  let data: unknown;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = undefined;
  }
  if (!response.ok) {
    const body = isApiErrorBody(data) ? data : undefined;
    throw new ApiError(response.status, body?.message ?? `Request failed (${response.status})`, body);
  }
  return data as T;
}

export const getUnitsSummary = () => request<UnitsSummaryDto>("/units/summary");
export const getGames = () => request<GameDto[]>("/games");

export const getAvailability = (type: UnitType, date: IsoDate) =>
  request<AvailabilityDto>(`/availability?type=${type}&date=${encodeURIComponent(date)}`);

/**
 * Starts a booking. The server answers with a Razorpay checkout when online
 * payment is on, or a pending request (checkout: null) when it is off.
 */
export const createBooking = (input: CreateBookingInput) =>
  request<CreateBookingResponse>("/payments/create-order", { method: "POST", body: input });

export const verifyPayment = (input: VerifyPaymentInput) =>
  request<{ outcome: "confirmed" | "already_confirmed" | "refund_required" | "ignored"; booking: BookingDto }>("/payments/verify", {
    method: "POST",
    body: input,
  });

export const releasePayment = (input: ReleasePaymentInput) =>
  request<BookingDto>("/payments/release", { method: "POST", body: input });

/** A booking made on this device; the code travels in a header so it stays out of URLs and logs. */
export const getBooking = (id: string, code: string) =>
  request<BookingDto>(`/bookings/${encodeURIComponent(id)}`, { headers: { "x-booking-code": code } });

/** "Find a booking": bookings matching both the phone and the code. */
export const lookupBookings = (phone: string, code: string) =>
  request<BookingDto[]>(`/bookings/lookup?${new URLSearchParams({ phone, code })}`);

export const getPublicSettings = () => request<PublicSettingsDto>("/settings/public");
export const getMembershipPlans = () => request<PublicMembershipPlanDto[]>("/membership");
export const getOffers = () => request<PublicOfferDto[]>("/offers");
export const getLiveRevision = () => request<{ revision: number }>("/live");

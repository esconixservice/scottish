import "server-only";

/**
 * OpenAPI 3 description of every /api route, served at /api/docs and rendered
 * with Swagger UI at /docs. Keep it next to the route handlers when adding endpoints.
 */

type Schema = Record<string, unknown>;

const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` });
const arrayOf = (name: string): Schema => ({ type: "array", items: ref(name) });
const ok = (schema: Schema, status = "200") => ({
  [status]: { description: "OK", content: { "application/json": { schema } } },
});
const errors = (...codes: number[]) =>
  Object.fromEntries(
    codes.map((code) => [String(code), { description: "Error", content: { "application/json": { schema: ref("ApiError") } } }]),
  );
const body = (schema: Schema) => ({ required: true, content: { "application/json": { schema } } });
const idParam = (name = "id") => ({ name, in: "path", required: true, schema: { type: "string" } });
const query = (name: string, schema: Schema, required = false, description?: string) => ({
  name,
  in: "query",
  required,
  schema,
  ...(description ? { description } : {}),
});

const admin = [{ adminCookie: [] }, { bearer: [] }];
const isoDate = { type: "string", format: "date", example: "2026-10-22" };
const unitType = { type: "string", enum: ["snooker", "pool", "ps5"] };
const bookingStatus = { type: "string", enum: ["pending", "awaiting_payment", "confirmed", "rejected", "cancelled", "expired"] };

export const openApiDocument = {
  openapi: "3.0.3",
  info: {
    title: "Scottish Club API",
    version: "2.0.0",
    description:
      "Bookings for snooker, pool and PS5, Razorpay payments, display content (membership and offers) and the admin panel. Runs as Next.js route handlers. " +
      "Times are Asia/Kolkata; a business date covers 11 AM to 1 AM the next morning by default. Prices are always computed on the server. " +
      "Admin routes accept the httpOnly session cookie (mutations also need the `x-admin-request: 1` header) or a Bearer token.",
  },
  servers: [{ url: "/" }],
  tags: [
    { name: "units" },
    { name: "availability" },
    { name: "bookings" },
    { name: "payments" },
    { name: "content" },
    { name: "settings" },
    { name: "live" },
    { name: "auth" },
    { name: "admin" },
  ],
  paths: {
    "/api/units": {
      get: { tags: ["units"], summary: "Active units with live status", responses: ok(arrayOf("Unit")) },
      post: {
        tags: ["admin"],
        summary: "Create a unit",
        security: admin,
        requestBody: body(ref("CreateUnit")),
        responses: { ...ok(ref("Unit"), "201"), ...errors(400, 401, 409) },
      },
    },
    "/api/units/summary": {
      get: { tags: ["units"], summary: "Free units per type right now", responses: ok(ref("UnitsSummary")) },
    },
    "/api/games": {
      get: {
        tags: ["units"],
        summary: "Bookable games (types with active units): slug, name, rate, card image, unit count and units free now",
        responses: ok({ type: "array", items: ref("Game") }),
      },
    },
    "/api/units/{id}": {
      patch: {
        tags: ["admin"],
        summary: "Rename or (de)activate a unit",
        security: admin,
        parameters: [idParam()],
        requestBody: body({ type: "object", properties: { name: { type: "string" }, isActive: { type: "boolean" } } }),
        responses: { ...ok(ref("Unit")), ...errors(400, 401, 404, 409) },
      },
      delete: {
        tags: ["admin"],
        summary: "Delete a unit without upcoming bookings",
        security: admin,
        parameters: [idParam()],
        responses: { "204": { description: "Deleted" }, ...errors(401, 404, 409) },
      },
    },
    "/api/units/{id}/status": {
      patch: {
        tags: ["admin"],
        summary: "Set free, busy (with busyUntil) or maintenance",
        security: admin,
        parameters: [idParam()],
        requestBody: body({
          type: "object",
          required: ["status"],
          properties: {
            status: { type: "string", enum: ["free", "busy", "maintenance"] },
            busyUntil: { type: "string", format: "date-time" },
          },
        }),
        responses: { ...ok(ref("Unit")), ...errors(400, 401, 404) },
      },
    },
    "/api/admin/units": {
      get: { tags: ["admin"], summary: "All units including inactive", security: admin, responses: ok(arrayOf("Unit")) },
    },
    "/api/availability": {
      get: {
        tags: ["availability"],
        summary: "Hourly slot grid for a unit type and business date",
        parameters: [query("type", unitType, true), query("date", isoDate, true)],
        responses: { ...ok(ref("Availability")), ...errors(400) },
      },
    },
    "/api/bookings": {
      get: {
        tags: ["admin"],
        summary: "List bookings",
        security: admin,
        parameters: [
          query("status", bookingStatus),
          query("type", unitType),
          query("from", isoDate),
          query("to", isoDate),
          query("search", { type: "string" }, false, "Customer name or phone"),
          query("page", { type: "integer", minimum: 1 }),
          query("pageSize", { type: "integer", minimum: 1, maximum: 100 }),
          query("sort", { type: "string", enum: ["createdAt", "businessDate", "startHour", "customerName", "status"] }),
          query("order", { type: "string", enum: ["asc", "desc"] }),
        ],
        responses: { ...ok(ref("BookingPage")), ...errors(400, 401) },
      },
      post: {
        tags: ["bookings"],
        summary: "Start a booking: pending (pay at club) or awaiting_payment with a Razorpay order, decided by the server. 10/min per IP",
        requestBody: body(ref("CreateBooking")),
        responses: { ...ok(ref("CreateBookingResponse"), "201"), ...errors(400, 404, 409, 429, 502) },
      },
    },
    "/api/bookings/admin": {
      post: {
        tags: ["admin"],
        summary: "Walk-in booking (confirmed immediately)",
        security: admin,
        requestBody: body(ref("CreateBooking")),
        responses: { ...ok(ref("Booking"), "201"), ...errors(400, 401, 409) },
      },
    },
    "/api/bookings/lookup": {
      get: {
        tags: ["bookings"],
        summary: "Find a booking: only bookings matching BOTH the phone and the booking code (SC-4821). 10/min per IP",
        parameters: [query("phone", { type: "string" }), query("code", { type: "string", pattern: "^(SC-?)?\\d{4}$" })],
        responses: { ...ok(arrayOf("Booking")), ...errors(400, 429) },
      },
    },
    "/api/bookings/{id}": {
      get: {
        tags: ["bookings"],
        summary: "One booking, for the device that made it (x-booking-code header must match)",
        parameters: [idParam(), { name: "x-booking-code", in: "header", required: true, schema: { type: "string", example: "SC-4821" } }],
        responses: { ...ok(ref("Booking")), ...errors(400, 404, 429) },
      },
    },
    "/api/bookings/{id}/confirm": {
      patch: {
        tags: ["admin"],
        summary: "Confirm a pending (pay-at-club) booking after calling the customer",
        security: admin,
        parameters: [idParam()],
        responses: { ...ok(ref("Booking")), ...errors(401, 404, 409) },
      },
    },
    "/api/bookings/{id}/reject": {
      patch: {
        tags: ["admin"],
        summary: "Reject a pending booking with an optional reason",
        security: admin,
        parameters: [idParam()],
        requestBody: body({ type: "object", properties: { reason: { type: "string", maxLength: 200 } } }),
        responses: { ...ok(ref("Booking")), ...errors(401, 404, 409) },
      },
    },
    "/api/bookings/{id}/cancel": {
      patch: {
        tags: ["admin"],
        summary: "Cancel an active booking (paid ones are flagged refund_required). Admin only: customers can view, not change, bookings",
        security: admin,
        parameters: [idParam()],
        responses: { ...ok(ref("Booking")), ...errors(401, 404, 409) },
      },
    },
    "/api/payments/create-order": {
      post: {
        tags: ["payments"],
        summary: "Same as POST /api/bookings: creates the booking (5-minute hold when paying online) and the Razorpay order",
        requestBody: body(ref("CreateBooking")),
        responses: { ...ok(ref("CreateBookingResponse"), "201"), ...errors(400, 404, 409, 429, 502) },
      },
    },
    "/api/payments/verify": {
      post: {
        tags: ["payments"],
        summary: "Checkout success: verifies the HMAC-SHA256 signature and confirms the booking",
        requestBody: body({
          type: "object",
          required: ["bookingId", "razorpayOrderId", "razorpayPaymentId", "razorpaySignature"],
          properties: {
            bookingId: { type: "string" },
            razorpayOrderId: { type: "string" },
            razorpayPaymentId: { type: "string" },
            razorpaySignature: { type: "string" },
          },
        }),
        responses: { ...ok({ type: "object", properties: { outcome: { type: "string", enum: ["confirmed", "already_confirmed", "refund_required", "ignored"] }, booking: ref("Booking") } }), ...errors(400, 404, 429) },
      },
    },
    "/api/payments/release": {
      post: {
        tags: ["payments"],
        summary: "Checkout dismissed or failed: frees the held slot at once",
        requestBody: body({ type: "object", required: ["bookingId", "razorpayOrderId"], properties: { bookingId: { type: "string" }, razorpayOrderId: { type: "string" } } }),
        responses: { ...ok(ref("Booking")), ...errors(400, 404, 429) },
      },
    },
    "/api/payments/webhook": {
      post: {
        tags: ["payments"],
        summary: "Razorpay webhook (payment.captured, order.paid, payment.failed). Verified with X-Razorpay-Signature; idempotent",
        responses: { ...ok({ type: "object" }), ...errors(400, 401, 503) },
      },
    },
    "/api/cron/expire-holds": {
      get: {
        tags: ["payments"],
        summary: "Marks lapsed payment holds as expired (Bearer CRON_SECRET). Availability never depends on it",
        responses: { ...ok({ type: "object", properties: { expired: { type: "integer" } } }), ...errors(401) },
      },
    },
    "/api/membership": { get: { tags: ["content"], summary: "Visible membership plans, in order. Fields: name, tier (silver|gold|custom), tierColor, price, duration, benefits[]", responses: ok({ type: "array", items: { type: "object" } }) } },
    "/api/offers": { get: { tags: ["content"], summary: "Visible offers whose validTill (IST) hasn't passed, in order. Fields: tag, title, value, valueLabel, games[], timeText, validTill, imageUrl", responses: ok({ type: "array", items: { type: "object" } }) } },
    "/api/admin/slots": {
      get: {
        tags: ["admin"],
        summary: "Blocked hours",
        security: admin,
        parameters: [query("date", isoDate), query("unitId", { type: "string" })],
        responses: ok(arrayOf("BlockedSlot")),
      },
      post: {
        tags: ["admin"],
        summary: "Block an hour",
        security: admin,
        requestBody: body({
          type: "object",
          required: ["unitId", "businessDate", "startHour", "reason"],
          properties: {
            unitId: { type: "string" },
            businessDate: isoDate,
            startHour: { type: "number", minimum: 0, maximum: 23.5, multipleOf: 0.5, description: "Clock hour; 20.5 = 8:30 PM" },
            reason: { type: "string" },
          },
        }),
        responses: { ...ok(ref("BlockedSlot"), "201"), ...errors(400, 401, 409) },
      },
    },
    "/api/admin/slots/{id}": {
      patch: {
        tags: ["admin"],
        summary: "Change a block's reason",
        security: admin,
        parameters: [idParam()],
        requestBody: body({ type: "object", required: ["reason"], properties: { reason: { type: "string" } } }),
        responses: { ...ok(ref("BlockedSlot")), ...errors(401, 404) },
      },
      delete: {
        tags: ["admin"],
        summary: "Unblock an hour",
        security: admin,
        parameters: [idParam()],
        responses: { "204": { description: "Unblocked" }, ...errors(401, 404) },
      },
    },
    "/api/settings/public": {
      get: { tags: ["settings"], summary: "Arena name, hours and booking window", responses: ok(ref("Settings")) },
    },
    "/api/admin/settings": {
      get: { tags: ["admin"], summary: "Settings", security: admin, responses: ok(ref("Settings")) },
      put: {
        tags: ["admin"],
        summary: "Update operating hours, slot length, booking window or name",
        security: admin,
        requestBody: body(ref("Settings")),
        responses: { ...ok(ref("Settings")), ...errors(400, 401) },
      },
    },
    "/api/admin/dashboard/{metric}": {
      get: {
        tags: ["admin"],
        summary: "Dashboard data built with aggregation pipelines",
        security: admin,
        parameters: [
          { name: "metric", in: "path", required: true, schema: { type: "string", enum: ["stats", "bookings-per-day", "estimated-sales", "peak-hours", "usage-by-type", "status-split"] } },
          query("days", { type: "integer", minimum: 1, maximum: 90 }, false, "7 for bookings-per-day, otherwise 30 by default"),
        ],
        responses: { ...ok({ type: "object" }), ...errors(401, 404) },
      },
    },
    "/api/live": {
      get: {
        tags: ["live"],
        summary: "Change counter; clients refetch when it moves",
        responses: ok({ type: "object", properties: { revision: { type: "integer" } } }),
      },
    },
    "/api/admin/live": {
      get: {
        tags: ["admin"],
        summary: "Change counter plus pending requests created since `since`",
        security: admin,
        parameters: [query("since", { type: "string", format: "date-time" })],
        responses: ok({
          type: "object",
          properties: { revision: { type: "integer" }, newRequests: arrayOf("Booking"), serverTime: { type: "string", format: "date-time" } },
        }),
      },
    },
    "/api/auth/login": {
      post: {
        tags: ["auth"],
        summary: "Sign in; sets the httpOnly session cookie. 5/min per IP",
        requestBody: body({
          type: "object",
          required: ["email", "password"],
          properties: { email: { type: "string", format: "email" }, password: { type: "string" } },
        }),
        responses: { ...ok({ type: "object" }), ...errors(400, 401, 429) },
      },
    },
    "/api/auth/logout": { post: { tags: ["auth"], summary: "Clear the session cookie", responses: { "204": { description: "Signed out" } } } },
    "/api/auth/me": { get: { tags: ["auth"], summary: "Current admin", security: admin, responses: { ...ok(ref("Admin")), ...errors(401) } } },
  },
  components: {
    securitySchemes: {
      adminCookie: { type: "apiKey", in: "cookie", name: "d8_admin" },
      bearer: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
    },
    schemas: {
      ApiError: {
        type: "object",
        properties: {
          statusCode: { type: "integer" },
          error: { type: "string" },
          message: { type: "string" },
          details: { type: "array", items: { type: "string" } },
          path: { type: "string" },
          timestamp: { type: "string", format: "date-time" },
        },
      },
      Unit: {
        type: "object",
        properties: {
          id: { type: "string" },
          name: { type: "string" },
          type: unitType,
          status: { type: "string", enum: ["free", "busy", "maintenance"] },
          busyUntil: { type: "string", format: "date-time", nullable: true },
          isActive: { type: "boolean" },
        },
      },
      CreateUnit: {
        type: "object",
        required: ["name", "type"],
        properties: { name: { type: "string" }, type: unitType, isActive: { type: "boolean" } },
      },
      UnitsSummary: {
        type: "object",
        additionalProperties: {
          type: "object",
          properties: { total: { type: "integer" }, free: { type: "integer" }, nextFreeAt: { type: "string", format: "date-time" } },
        },
      },
      Game: {
        type: "object",
        properties: {
          slug: unitType,
          name: { type: "string" },
          unitNoun: { type: "string" },
          ratePerHour: { type: "number", nullable: true },
          imageUrl: { type: "string" },
          unitCount: { type: "integer" },
          freeNowCount: { type: "integer" },
        },
      },
      Availability: {
        type: "object",
        properties: {
          type: unitType,
          date: isoDate,
          hours: { type: "array", items: { type: "integer" } },
          units: {
            type: "array",
            items: {
              type: "object",
              properties: {
                unit: ref("Unit"),
                slots: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      startHour: { type: "number" },
                      startsAt: { type: "string", format: "date-time" },
                      endsAt: { type: "string", format: "date-time" },
                      state: { type: "string", enum: ["available", "pending", "booked", "busy", "maintenance", "past"] },
                    },
                  },
                },
              },
            },
          },
          generatedAt: { type: "string", format: "date-time" },
        },
      },
      CreateBooking: {
        type: "object",
        required: ["unitId", "businessDate", "startHour", "customerName", "customerPhone"],
        properties: {
          unitId: { type: "string" },
          businessDate: isoDate,
          startHour: { type: "number", minimum: 0, maximum: 23.5, multipleOf: 0.5, description: "Clock hour; 20.5 = 8:30 PM" },
          durationHours: { type: "number", enum: [0.5, 1], default: 1 },
          customerName: { type: "string", minLength: 2, maxLength: 60 },
          customerPhone: { type: "string", example: "+91 98765 43210" },
        },
      },
      Booking: {
        type: "object",
        properties: {
          id: { type: "string" },
          code: { type: "string", example: "SC-4821", description: "Short code the customer uses with their phone to look the booking up." },
          unitId: { type: "string" },
          unitName: { type: "string" },
          unitType,
          businessDate: isoDate,
          startHour: { type: "number" },
          durationHours: { type: "number" },
          startsAt: { type: "string", format: "date-time" },
          endsAt: { type: "string", format: "date-time" },
          customerName: { type: "string" },
          customerPhone: { type: "string" },
          status: bookingStatus,
          source: { type: "string", enum: ["online", "walk-in"] },
          pricePerHour: { type: "number", nullable: true, minimum: 0, maximum: 100000, description: "Hourly rate saved when the booking was created." },
          amount: { type: "number", nullable: true, description: "Price in rupees computed by the server: the rate for 1 hour, half for 30 minutes." },
          rejectionReason: { type: "string", nullable: true },
          confirmedAt: { type: "string", format: "date-time", nullable: true },
          holdExpiresAt: { type: "string", format: "date-time", nullable: true, description: "When an awaiting_payment hold lapses." },
          payment: {
            type: "object",
            nullable: true,
            properties: {
              status: { type: "string", enum: ["created", "paid", "failed", "refund_required"] },
              razorpayOrderId: { type: "string", nullable: true },
              razorpayPaymentId: { type: "string", nullable: true },
              amountPaise: { type: "integer" },
              paidAt: { type: "string", format: "date-time", nullable: true },
            },
          },
          createdAt: { type: "string", format: "date-time" },
          updatedAt: { type: "string", format: "date-time" },
        },
      },
      CreateBookingResponse: {
        type: "object",
        properties: {
          booking: ref("Booking"),
          checkout: {
            type: "object",
            nullable: true,
            description: "Present when online payment is on. Never contains the key secret.",
            properties: {
              keyId: { type: "string" },
              orderId: { type: "string" },
              amountPaise: { type: "integer" },
              currency: { type: "string", enum: ["INR"] },
              bookingId: { type: "string" },
              expiresAt: { type: "string", format: "date-time" },
            },
          },
        },
      },
      BookingPage: {
        type: "object",
        properties: {
          items: arrayOf("Booking"),
          total: { type: "integer" },
          page: { type: "integer" },
          pageSize: { type: "integer" },
          totalPages: { type: "integer" },
        },
      },
      DailyEstimatedSales: {
        type: "object",
        properties: {
          date: isoDate,
          estimatedBookingValue: { type: "number", nullable: true, description: "Null when a confirmed booking lacks a saved price." },
          bookingCount: { type: "integer" },
          missingEstimateCount: { type: "integer" },
        },
      },
      BlockedSlot: {
        type: "object",
        properties: {
          id: { type: "string" },
          unitId: { type: "string" },
          unitName: { type: "string" },
          businessDate: isoDate,
          startHour: { type: "number" },
          reason: { type: "string" },
          createdAt: { type: "string", format: "date-time" },
        },
      },
      Settings: {
        type: "object",
        properties: {
          arenaName: { type: "string" },
          openHour: { type: "integer", minimum: 0, maximum: 23 },
          closeHour: { type: "integer", minimum: 0, maximum: 23 },
          slotDurationHours: { type: "integer", minimum: 1, maximum: 4 },
          bookingWindowDays: { type: "integer", minimum: 1, maximum: 14 },
          hourlyRates: {
            type: "object",
            properties: Object.fromEntries(["snooker", "pool", "ps5"].map((type) => [type, { type: "number", nullable: true, minimum: 0, maximum: 100000 }])),
          },
          gameImages: {
            type: "object",
            properties: Object.fromEntries(["snooker", "pool", "ps5"].map((type) => [type, { type: "string", maxLength: 500 }])),
          },
          onlinePaymentEnabled: { type: "boolean" },
          contact: {
            type: "object",
            properties: Object.fromEntries(["address", "phone", "whatsapp", "instagram", "mapLink", "mapEmbedUrl", "whatsappCommunityUrl"].map((key) => [key, { type: "string" }])),
          },
        },
      },
      Admin: { type: "object", properties: { id: { type: "string" }, email: { type: "string" }, name: { type: "string" } } },
    },
  },
} as const;

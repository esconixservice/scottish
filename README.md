# Scottish Club

Booking website and admin dashboard for **Scottish Club**, a snooker, pool and PS5 club in Kannur District, Kerala. *Play More. Pay Less.*

- **Customers** land on a one-screen home page (Book Now, Membership, Offers), see live table status and book 30 minutes or an hour with just a name and phone number. They pay online with Razorpay when it's switched on, and follow their bookings under **My Bookings**, with no login.
- **Staff** confirm requests, manage tables, rates and hours, and keep membership plans and offers up to date.

Everything is **one Next.js app**: the pages and the backend (`app/api/*` route handlers) deploy together as a single Vercel project. Outside services:
- **MongoDB** (required)
- **Razorpay** (optional, for online payment)
- **Cloudinary** (optional, for photo uploads)

## Quick start (local)

Requires **Node.js 20.9+** and **MongoDB** (Docker or a local `mongod`).

```bash
npm install                                      # installs and builds packages/shared
docker compose up -d mongo                       # or run a local mongod on 27017
cp apps/web/.env.example apps/web/.env.local     # then set JWT_SECRET and the SEED_ADMIN_* values
npm run seed                                     # demo tables, rates, plans, offers, bookings, admin
npm run dev                                      # http://localhost:3000
```

| URL | What |
| --- | --- |
| http://localhost:3000 | Website (3D intro on load or refresh, then the home page) |
| http://localhost:3000/book | Booking: choose a game, then /book/snooker, /book/pool or /book/ps5 |
| http://localhost:3000/my-bookings | Bookings made on this device, plus "Find a booking" by phone + booking code |
| http://localhost:3000/admin | Admin dashboard |
| http://localhost:3000/docs | API docs (Swagger UI; JSON at `/api/docs`) |

**Logo:** `apps/web/public/logo.png` is the full-colour cue-and-8-ball wordmark, a transparent PNG cut from the master artwork. To replace it, keep the same file name and roughly the same proportions (about 4:1).

**Home background:** `apps/web/public/hall-bg.webp` (the club floor photo, about 150 KB). Swap the file to change it.

**On your phone:** open `http://<your computer's IP>:3000` on the same Wi-Fi.

### Scripts (repo root)

| Script | Does |
| --- | --- |
| `npm run dev` | Shared package (watch) + Next.js dev server |
| `npm run build` | Production build |
| `npm start` | Runs the production build |
| `npm run lint` | All workspaces |
| `npm test` | Vitest (in-memory MongoDB). Covers availability rules, double-booking races, payments (signatures, webhook idempotency, holds) and the end-to-end API flow |
| `npm run seed` | **Wipes** and reseeds the database at `MONGODB_URI` (refuses when `NODE_ENV=production` unless `--force`) |

## Environment variables (`apps/web/.env.local`, and Vercel → Settings → Environment Variables)

| Variable | Required | Purpose |
| --- | --- | --- |
| `MONGODB_URI` | yes | MongoDB connection string |
| `JWT_SECRET` | yes | 32+ random characters; signs the admin session cookie |
| `JWT_EXPIRES_IN` | no (`12h`) | Admin session length |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`, `SEED_ADMIN_NAME` | for `npm run seed` | The admin account the seed creates |
| `RAZORPAY_KEY_ID` | for online payment | `rzp_test_…` (test) or `rzp_live_…` (live) |
| `RAZORPAY_KEY_SECRET` | for online payment | **Server only.** Never exposed to the browser |
| `RAZORPAY_WEBHOOK_SECRET` | recommended | Verifies webhook calls (backup confirmation) |
| `NEXT_PUBLIC_RAZORPAY_KEY_ID` | no | Same as `RAZORPAY_KEY_ID`. Not needed, because the server sends the key id with each order |
| `CRON_SECRET` | on Vercel | Bearer token Vercel Cron sends to `/api/cron/expire-holds` |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | for uploads | Offer image uploads (without them, admins paste image URLs) |
| `CLOUDINARY_FOLDER` | no (`scottish-club`) | Upload folder |
| `NEXT_PUBLIC_IMAGE_HOSTS` | no (`res.cloudinary.com`) | Hosts `next/image` optimizes |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | no | Admin device push notifications (`npx web-push generate-vapid-keys`) |

## Razorpay setup (test mode first)

1. **Get test keys.** Sign in at dashboard.razorpay.com and switch to **Test mode**. Go to **Account & Settings → API Keys → Generate Test Key**, then put the key id and secret in `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
2. **Add the webhook.** Go to **Account & Settings → Webhooks → Add New Webhook**:
   - URL: `https://<your-domain>/api/payments/webhook` (Admin → Settings shows the exact URL with a copy button).
   - Secret: any long random string. Put the same value in `RAZORPAY_WEBHOOK_SECRET`.
   - Active events: `payment.captured`, `payment.failed`, `order.paid`.
   - Razorpay can't reach `localhost`. To test webhooks locally, expose your dev server with a tunnel (for example `ngrok http 3000`) and use that URL. Checkout itself works on localhost without the webhook.
3. **Make sure every game has an hourly rate** (Admin → Settings → Hourly rates). A game without a rate can't be paid online.
4. **Turn it on:** Admin → Settings → **Online payment**. The card shows whether the keys and webhook secret are set, and whether you're in **Test mode** or on **Live keys**.
5. **Test a booking** with Razorpay's test cards or test UPI (see "Test cards" in the Razorpay docs).
   - The booking confirms instantly, and the admin list shows **Paid online**.
   - Closing the payment window frees the slot straight away.
6. **Go live:** generate **Live** keys and a live-mode webhook (the same URL with a new secret), replace the three Razorpay variables in Vercel, and redeploy.

### How payment works

- **Payment off:**
  1. The booking is created as `pending`.
  2. Admin → Bookings (or the dashboard) shows **Accept**, which asks *"Have you confirmed this booking by calling the customer?"*.
  3. Only **Yes, confirmed by call** confirms the booking. The customer pays at the club.
- **Payment on:**
  1. The server prices the booking (1 hr = the rate, 30 min = half) and creates it as `awaiting_payment` with a **5-minute hold** (`holdExpiresAt`).
  2. The server creates the Razorpay order and the browser opens Checkout. The key secret never leaves the server.
  3. Checkout success → `POST /api/payments/verify` checks the HMAC-SHA256 signature (`order_id|payment_id`) and confirms the booking.
  4. The webhook (`payment.captured` / `order.paid`) confirms it too, in case the browser closes first. Its signature is checked on the raw body, and duplicate events are ignored.
  5. A dismissed or failed payment frees the slot at once (`/api/payments/release`). An abandoned hold lapses after 5 minutes.
  6. If money arrives after the hold lapsed: the booking is confirmed when the slot is still free. Otherwise it is marked **Refund needed** in the admin list, and you refund it from the Razorpay dashboard. Admin-cancelled paid bookings are flagged the same way.
- **Holds never block wrongly:**
  - Availability ignores lapsed `awaiting_payment` holds by reading `holdExpiresAt`, so correctness doesn't depend on a cleanup job.
  - Lapsed holds are also swept before every new booking, throttled on reads, and daily by Vercel Cron (`vercel.json`). Hobby plans only allow daily crons; on Pro you can make it every few minutes.
- **No double booking:** unique partial indexes on `(unit, date, start)` and on every 30-minute cell cover `pending`, `awaiting_payment` and `confirmed`. A second concurrent booking gets `409`.

## Deploy to Vercel

1. **Database:** MongoDB Atlas (free tier). Add a database user, allow `0.0.0.0/0` under Network Access, and copy the connection string with `/scottish` before the `?`.
2. **Import the repo** in Vercel: Framework **Next.js**, Root Directory **`apps/web`**, default build and install commands.
3. **Environment variables:** set the ones in the table above for Production (and Preview if you use it). Generate `JWT_SECRET` and `CRON_SECRET` with:
   `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`
4. **Deploy.** Then create the admin account once, from your computer:
   1. Point `MONGODB_URI` in `apps/web/.env.local` at Atlas.
   2. Set a strong `SEED_ADMIN_PASSWORD` and run `npm run seed`.
   3. Point `MONGODB_URI` back. The seed **deletes** everything, so run it only before real bookings exist.
5. Add the Razorpay webhook with your production domain (see above).

## Business rules

- **Games:** Snooker, Pool and PS5. Admin → Units adds or removes tables and stations, and Settings sets the hourly rate per game.
- **Hours:** 11:00 AM to 1:00 AM by default (Settings). A closing hour at or before the opening hour means the session runs past midnight. Slots after midnight belong to the previous day's session (`businessDate`), so 12:30 AM on the 23rd is booked under the 22nd. All time logic runs in **Asia/Kolkata**.
- **Durations:** customers choose 30 min or 1 hr on a 30-minute grid.
- **Booking window:** today plus the following days, 3 days in total by default (Settings).
- **Statuses:** `pending`, `awaiting_payment`, `confirmed`, `rejected`, `cancelled`, `expired`. Walk-ins created by an admin are confirmed immediately.
- **Booking codes:** every booking gets a short code like `SC-4821`, shown on the success screen, in My Bookings and in the WhatsApp confirmation (Admin → Bookings → WhatsApp on a confirmed booking). Codes aren't unique on their own; they go with the booking id.
- **My Bookings (no login):** the browser keeps the id and code of each booking made on it (localStorage) and fetches their live status (`GET /api/bookings/:id` with an `x-booking-code` header). Only those bookings show: there is no search by phone number, so nobody can see someone else's bookings by typing their number. A booking made on another phone shows on that phone only.
- **Customers can't cancel or edit.** They view bookings only; cancelling is admin-only.
- **Phones:** 10-digit Indian mobiles (starting 6 to 9), optional +91, stored as 10 digits.
- **Booking flow:** Home → Book Now → `/book` ("What are you playing?": one card per game with its rate, a photo and how many tables are free now, from `GET /api/games`) → `/book/[game]` (table → day → length → time for that game, then details and payment). The table, day and length are kept in the URL (`?unit=&date=&duration=`). Unknown games, and games with no active units, go back to `/book`. On phones the page is kept short: one header line (back arrow, "Book Snooker", rate), no step labels, times that have already started are hidden. Tapping a time opens the booking sheet straight away (no selected state, no Continue step); closing it clears the pick, and so does leaving the page. The sheet closes by tapping its top bar or dragging it down. Game icons are photos in `public/images/games` (`GameArt`). Card photos are set in Admin → Settings → Game cards; empty uses the built-in photo.
- **Footer:** every public page ends with a small "Crafted by Esconix" badge linking to Esconix's Instagram (`components/site/SiteFooter.tsx`).
- **Home page:** exactly one screen (100dvh, no scrolling) from 360×640 up. The lock sits on the site frame only while the home page is on screen (HomeScreen sets `data-home`), never on html/body, so every other page scrolls normally. Phones and portrait tablets: header → Membership and Offers cards centred in the free space → Book Now in the thumb zone → live availability → Call / WhatsApp / Instagram (shown when set in Settings), above the safe-area inset. From 1024px wide: "SNOOKER • POOL • PS5" and Book Now on the left, the cards on the right. No navbar, food, gallery or footer on the public site.
- **Membership:** display only. Each plan has a tier (silver, gold or a custom colour) for its metallic tick; **View Plans** opens a sheet with prices, benefits and Call / WhatsApp buttons.
- **Offers:** display only (no discount is applied to bookings). Fields: tag, title, value + value label ("FLAT 25%" / "OFF"), games, time text, last day, optional image (without one, the card shows a racked set of balls, `public/images/offers/rack-only.webp`). Several offers rotate every 5 seconds and can be swiped. An offer disappears on its own after its last day (IST), on the server and on open pages.

## Design tokens

All colours are CSS variables in `apps/web/src/app/globals.css` and are exposed to Tailwind as `felt`, `olive`, `yellow`, `ink`, `surface`, `text` and `muted`.

| Token | Use |
| --- | --- |
| `--felt-green` `#0B7A3E`, `--felt-green-dark` `#075C2E` | Brand colour, primary surfaces, selected states |
| `--olive` `#5E6B2A`, `--olive-dark` `#3E471C` | Secondary surfaces (offer cards) |
| `--yellow` `#F5C518` | CTAs, active nav and key highlights only. Yellow text appears only on black/dark surfaces, never on olive |
| `--black` `#0A0A0A`, `--surface` `#141414` | Page and cards |
| `--text` `#F2F2F2`, `--text-muted` `#A8A8A8` | Text |

## 3D intro

- **Where:** `src/features/intro`. It is three.js with React Three Fiber and drei, loaded with `next/dynamic({ ssr: false })` so three.js stays out of the main bundle.
- **What it does:** the player's view of a break shot on a real-proportioned pool table (2:1, ball at 1/50 of its length), built only from code: felt with pocket cut-outs, cushions, a polished wood rail with brass diamond sights, six pockets with brass rims, hanging lamps, and the club behind it: dark wood panels lit by beige downlights, the Scottish logo mounted on the wall as the sign, and a cue rack either side. The logo appears only as the wall sign; the loader before it is just the 8-ball. The cue points at the cue ball; a full 15-ball rack waits on the foot spot. Swipe up, scroll, click or tap and the cue strikes, the cue ball breaks the rack, the balls spread (one or two drop), the camera rises, and about 1.3 s after the break the layer slides up.
- **Files:** `table-geometry.ts` (dimensions and pockets; unit-tested), `break-physics.ts` (the break: a small seeded 2D ball simulation, the same every time; unit-tested), `BilliardTable.tsx` (the table), `IntroScene.tsx` (camera, lights, balls, cue, animation, and the room behind the table: an oak-panelled wall with downlights, the logo as a wall sign, triangle racks and cue racks, modelled on the hall photo), `IntroGate.tsx` (the overlay, gestures and Skip). To change how the break plays out, adjust `BREAK_SEED`, `BREAK_SPEED` or the friction constants in `break-physics.ts` and keep its tests passing.
- **When it shows:** when a page load starts on the home page (opening the site, or refreshing the home page), with a Skip button. While the 3D scene loads, a black 8-ball turns in 3D (`EightBallLoader.tsx`: a sphere drawn per pixel on a small canvas, since three.js is what is loading). Coming back to the home page through the site's links (the logo, a back arrow) doesn't replay it. Reduced-motion users and devices without WebGL get a still of the same scene (`public/intro/break-wide.webp` and `break-tall.webp`, rendered from it); re-render those if the scene changes. The page underneath is always rendered, so the intro never blocks it.

## Folder structure

```
.
├─ docker-compose.yml             MongoDB for local development
├─ packages/shared                @scottish/shared: DTOs, enums, pricing, phone validation, Asia/Kolkata time helpers
└─ apps/web                       The whole product (Next.js 16, App Router)
   ├─ src/app/(site)              /, /book, /book/[game], /book/success, /my-bookings
   ├─ src/app/admin               /admin/login and the (panel) routes: dashboard, bookings, units, slots,
   │                              membership, offers, settings
   ├─ src/app/api                 Route handlers (payments/*, cron/*, admin/*, bookings/*, …)
   ├─ src/proxy.ts                Protects /admin/* and /api/admin/* (Next 16's replacement for middleware.ts)
   ├─ src/server                  Server-only: models, db, auth, razorpay, validation (zod), services/*
   ├─ src/features                home screen, booking flow, intro, my-bookings, admin screens
   ├─ src/components, hooks, lib  UI kit, data hooks, API clients, Razorpay Checkout loader
   ├─ scripts/seed.ts             npm run seed
   └─ vercel.json                 Cron for /api/cron/expire-holds
```

## Security notes

- **Admin session:** an httpOnly, SameSite=Lax JWT cookie. `proxy.ts` guards `/admin/*` and `/api/admin/*`, and every admin handler checks it again. Admin mutations also need the `x-admin-request: 1` header (CSRF).
- **Secrets:** Razorpay and Cloudinary secrets are read only on the server. The browser gets the public key id, the order id and short-lived upload signatures.
- **Payments:**
  - Prices are computed on the server; any client price is ignored.
  - Payments are verified by signature, and webhook signatures by `timingSafeEqual` on the raw body.
  - Captured amounts are checked against the order.
- **Input:**
  - Every API input goes through zod; unknown fields are rejected.
  - Free text is sanitised.
  - Map embeds are limited to Google Maps.
- **Rate limits (per IP, per instance):**
  - 10/min on booking
  - 20/min on payment verify and release
  - 5/min on login
- **Headers:** security headers on every response. COOP is `same-origin-allow-popups` so Razorpay's UPI and netbanking popups work.

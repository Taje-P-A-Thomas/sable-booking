# Sable · salon and clinic booking (concept app)

![CI](https://github.com/Taje-P-A-Thomas/sable-booking/actions/workflows/ci.yml/badge.svg)

Find a salon, barber, spa or clinic, pick services and a stylist, choose a free time, pay a deposit and get reminders, all in one React Native codebase for **Android, iPhone and web**.
Concept project. Designed and Developed by Tajé Pierre André Thomas. Every business, person and review is made up, and checkout is simulated: no card details are collected and no money moves (the optional PayPal payment runs on PayPal's test sandbox only).

## Screenshots

From the live web version, December 2026.

| Home | Venue page |
|---|---|
| ![Explore: search, categories and next free times from the server](docs/screenshots/home.jpg) | ![Venue page with services, prices and the booking bar](docs/screenshots/business.jpg) |
| Explore: search, categories and next free times from the server | Venue page with services, prices and the booking bar |

| Venue owner view | Sign in |
|---|---|
| ![Venue owner view (demo): today's bookings with Arrived and No-show](docs/screenshots/venue-view.jpg) | ![Account: one-tap demo customer, sign in, or the venue owner demo](docs/screenshots/sign-in.jpg) |
| Venue owner view (demo): today's bookings with Arrived and No-show | Account: one-tap demo customer, sign in, or the venue owner demo |

On a phone:

| Explore | Business | Pick a time | Checkout | Booked | Bookings | Profile |
|---|---|---|---|---|---|---|
| ![Explore](docs/screenshots/01-explore.png) | ![Business](docs/screenshots/02-business.png) | ![Time](docs/screenshots/03-time.png) | ![Checkout](docs/screenshots/04-checkout.png) | ![Booked](docs/screenshots/06-booked.png) | ![Bookings](docs/screenshots/07-bookings.png) | ![Profile](docs/screenshots/10-profile.png) |

## Features
- **Accounts and live bookings (new, Dec 2026):** sign up or sign in with email and password, or tap **Try the demo account**. Bookings are kept in Postgres on the server, so they follow you to any phone and the same time can never be booked twice. If the server can't be reached, the app keeps working on the phone and says *Offline: saved on this phone*.
- **Real availability from the server:** free times are worked out on the server from each venue's opening hours minus every live booking and blocked time. If someone takes your time while you pay, you get a friendly *just taken* message with that day's fresh times, one tap to switch (a PayPal test payment that already went through is kept for the new time).
- **Booking rules on the server:** prices and deposits are computed there, never trusted from the app; reschedule and cancel close 2 hours before a visit; refunds follow each venue's free-cancellation window; one account can never see or change another's bookings.
- **Venue owner view:** tap **Try the venue owner demo** (Halcyon Hair Lounge) to see a day's bookings, mark visits *Arrived* or *No-show* (with undo), and block time off for a break or training so customers can't book it.
- **Colour that means something:** deep plum is the one main action colour; green means confirmed or checked in, amber means waiting or needs attention, red is only for errors and destructive actions. Every text colour pairing meets WCAG AA (4.5:1).
- **Maps:** every place shows its spot on a free OpenStreetMap map, with a Directions button that opens Google Maps; price levels ($ to $$$) shown per place.
- **Design:** Editorial style with serif headings and a new arch logo. New app icon, splash screen and web icon to match (Dec 2026).
- **Motion:** screens slide in, lists and cards ease in one after another, and buttons spring under your finger. Picking a staff member with nothing left that day jumps to their next free day.
- **Accessibility:** every text colour meets WCAG AA contrast, every input, switch and photo has a label a screen reader can read, tap targets are at least 32 points (44 on buttons, icon buttons and every new control), and no text is smaller than 11 points. Checked with axe-core during development.
- **Explore**: search by service, place or area, category chips, "next up" appointment, top-rated carousel, and a live "next free slot" badge on every card
- **Business pages**: services with durations and prices (pick several), team, reviews, opening hours, deposit and cancellation policy, favourites
- **Real availability logic**: 15-minute start times that fit the whole visit before closing, skip closed days, avoid other customers' bookings and your own, per stylist or "Anyone"
- **Mock in-app payment**: deposit or pay in full with demo cards, pay at the venue where the place allows it, processing state, receipt with reference code, and an optional PayPal test-sandbox payment (see below)
- **Reminders**: local notifications 1 day, 2 hours or 30 minutes before (your choice), cancelled or moved automatically when the booking changes
- **Calendar**: add to the phone calendar (expo-calendar) or download an .ics file on the web; optional auto-add for every new booking
- **Manage bookings**: month calendar with dots, upcoming and past lists, reschedule into a new free slot, cancel with the refund rules applied, book again
- Light theme, haptics, safe areas, deep-link-safe back navigation; reminders and calendar events stay on the phone

## Pay with PayPal (test sandbox)

Review and pay can also offer **Pay with PayPal (test sandbox)** for the deposit (or the full price), beside the demo cards and pay at the venue. It is a **test only**: it runs on PayPal's sandbox, where no real money moves, and every PayPal screen says so. The demo cards stay the default, and when no PayPal client ID is set the app works exactly as before.

- **Prices:** prices are in J$, but PayPal takes US dollars, so the PayPal charge is worked out at a fixed demo rate (US$1 = J$160) and both amounts are shown at checkout.
- **On the web preview:** PayPal's own buttons appear on the review and pay page. After PayPal captures the test payment, the preview's server checks it with PayPal, then the booking is made.
- **On a phone:** tapping **Pay with PayPal (test)** opens the web preview's PayPal page (`/paypal-checkout`) in the browser. After paying, the page sends you back into the app through its link scheme (`sable://paypal-return`), and the app checks the payment and makes the booking. The web preview's address is one constant, `WEB_PREVIEW_URL` in `src/lib/paypal.ts`. The phone shows the PayPal option when the build has the client ID or when the web preview's `/api/paypal-config` says PayPal is on.
- **Server check:** `api/paypal-verify.ts` is a Vercel function that sits next to the static web export. It asks PayPal's sandbox API whether the order is COMPLETED, in US dollars, for the exact amount and for this checkout's reference. Without `PAYPAL_CLIENT_SECRET`, or if PayPal can't be reached, the payment is kept but marked **test, not server-checked** on the booking. Each PayPal order id pays for one booking only. Moving a booking to a new time charges nothing, so PayPal isn't shown there.

| Variable | Where | What it does |
|---|---|---|
| `NEXT_PUBLIC_PAYPAL_CLIENT_ID` | Vercel (build time) | Public client ID of a PayPal sandbox app. `npm run build:web` passes it to Expo as `EXPO_PUBLIC_PAYPAL_CLIENT_ID`. Empty means no PayPal option. |
| `EXPO_PUBLIC_PAYPAL_CLIENT_ID` | local builds | The same client ID, set directly. |
| `PAYPAL_CLIENT_SECRET` | Vercel (server only) | Lets `api/paypal-verify` ask PayPal about a payment. Never put it in the app. |
| `PAYPAL_ENV` | Vercel | Leave unset for the sandbox. |

See `.env.example`. After changing a variable on Vercel, redeploy so the web build picks it up.

**To test it:** at [developer.paypal.com](https://developer.paypal.com) open **Testing Tools > Sandbox Accounts**, use the sandbox **Personal** (buyer) account's email and password (or create one), and pay with that on the PayPal screen. Never use a real PayPal account.

## Full stack: how it fits together

```
 Sable app (Expo: Android, iPhone, web)
   │  src/lib/api.ts · HTTPS + JSON · session as "Authorization: Bearer <token>" · 12 s timeouts
   │  web calls its own site; phones call https://sable-booking.vercel.app
   ▼
 Vercel functions (api/*.ts, next to the static web export)
   auth · catalog · availability · bookings · venue · paypal-config · paypal-verify
   │  server/*.ts: accounts, availability, booking rules, venue tools (shared rules in src/lib/rules.ts)
   ▼
 Postgres (Neon, DATABASE_URL) · tables created and the catalogue seeded on first use
```

If `DATABASE_URL` isn't set or the server can't be reached, the functions answer **503** and the app falls back to on-device mode (the original behaviour, sample data in AsyncStorage).

### Data model
| Table | What it holds |
|---|---|
| `businesses`, `services`, `staff`, `opening_hours` | The venue catalogue, seeded from `src/lib/data.ts` (re-seeded when `SEED_VERSION` changes) |
| `users` | Email, name, scrypt password hash with its own salt, `role` (`customer` or `owner`), `venue_id` for owners, `is_demo` |
| `sessions` | SHA-256 hash of each session token (the token itself is never stored), 30-day expiry |
| `auth_attempts` | Hashed IP and time of each sign-in, for the limit of 10 tries per 10 minutes |
| `bookings` | Customer bookings, sample bookings from made-up customers, and blocked time (`kind`), with start/end, staff, price, paid, PayPal order (unique), `status` (`booked`, `cancelled`, `arrived`, `no_show`) |
| `seeded_days` | Which venue days already have their sample bookings |
| `app_meta` | Seed version |

Double-booking is stopped twice: every booking write takes a per-venue transaction lock and re-checks the time, and Postgres itself refuses overlapping live bookings for the same person (`EXCLUDE USING gist` with `btree_gist`).

### API
| Route | What it does |
|---|---|
| `GET /api/auth` | The signed-in account (or `null`) |
| `POST /api/auth` | `{ action: 'signup' \| 'signin' \| 'demo' \| 'signout' }`; `demo` takes `as: 'customer' \| 'owner'` |
| `GET /api/catalog` | Venues with services, staff and hours (also the app's "is the server up?" check) |
| `GET /api/availability?business=&services=a,b&from=YYYY-MM-DD&days=21&ignore=` | Free start times per day, with who is free |
| `GET /api/bookings?limit=&before=` | This account's bookings, newest first, in pages |
| `POST /api/bookings` | Book: `{ businessId, serviceIds, staffId, start, method, payFull, paypal? }`; 409 `slot_taken` comes with fresh `slots` |
| `PATCH /api/bookings?id=` | `{ action: 'reschedule', start, staffId }` or `{ action: 'cancel' }` |
| `GET /api/venue?day=` | Owners: the day's bookings and blocks with totals |
| `POST /api/venue` | Owners: `mark` (arrived, no-show, undo), `block`, `unblock` |
| `GET /api/paypal-config`, `POST /api/paypal-verify` | PayPal sandbox switch and payment check (below) |

### Demo accounts
- **Demo customer** (Alex Morgan): shared by every visitor; its bookings go back to a small sample history every 6 hours, and it keeps at most 12 upcoming bookings.
- **Venue owner demo** (Halcyon Hair Lounge): sees and runs that venue's day; it can hold at most 8 upcoming blocks.

### Run the server locally
```bash
npm install
# a local Postgres, e.g. postgres://postgres:pg@localhost:5432/sable
DATABASE_URL=postgres://postgres:pg@localhost:5432/sable npx vercel dev
```
Without Vercel's CLI the app still runs (`npx expo start --web`) in on-device mode.

| Variable | Where | What it does |
|---|---|---|
| `DATABASE_URL` | Vercel (server only) | Postgres connection string. TLS is used for anything but localhost. Unset means on-device mode. |
| `TEST_DATABASE_URL` | local / CI | A throwaway database for `npm test` (the server tests wipe it). Unset means those tests are skipped. |

## How booking works
```
Business ──► pick services (total minutes and price)
                 │
                 ▼
 freeSlots(business, day, minutes, staff, myBookings)
   · opening hours and closed days
   · other customers' bookings (deterministic sample data)
   · your own bookings, ignoring the one being rescheduled
                 │  15-minute start times that fit the whole visit
                 ▼
 Checkout ── deposit / full / at venue (simulated payment)
                 │
                 ▼
 confirm() ── save booking ── schedule reminders ── optional calendar event
                 │
     reschedule: cancel old reminders and event, keep what was paid
     cancel:     refund if outside the free-cancellation window
```

## Tech
| Layer | Choice |
|---|---|
| App | React Native 0.88, Expo SDK 58, TypeScript (strict) |
| Navigation | Expo Router (tabs, business stack, booking flow, receipt) |
| State | React context store: server bookings for the signed-in account, AsyncStorage on the phone when offline |
| Server | Vercel functions (TypeScript), `pg` with a small pool, Postgres on Neon, scrypt passwords, hashed session tokens |
| Native APIs | expo-notifications (scheduled local reminders, Android channel), expo-calendar, expo-haptics, expo-linear-gradient |
| Builds | GitHub Actions APK workflow, EAS profiles, static web export |

## Project layout
```
src/
  app/          (tabs)/index · bookings · profile · business/[id] · book · checkout · booking/[id]
  components/   BizCard, BookingCard, ui (buttons, stars, avatars, gradient art)
  lib/          data.ts (sample places), slots.ts (on-device availability), rules.ts (rules shared with the server),
                api.ts (server client), store.tsx, useAvailability.ts, reminders.ts, calendar.ts
api/            Vercel functions: auth, catalog, availability, bookings, venue, paypal-config, paypal-verify
server/         db.ts, schema.ts, auth.ts, catalog.ts, availability.ts, bookings.ts, demo.ts, venue.ts, http.ts
tests/          node:test suites; server.test.mjs runs against Postgres when TEST_DATABASE_URL is set
```

## Run it
```bash
npm install
npx expo start          # Expo Go on Android or iPhone
npx expo start --web
```

## Installable builds
- **Android APK**: `.github/workflows/android-apk.yml` builds one on every push to `main` (see the `latest-apk` release).
- EAS: `npx eas-cli@latest build -p android --profile preview`, or `-p ios` with an Apple Developer account.
- Web preview: `npm run build:web` (runs `npx expo export -p web`; a `vercel.json` is included, with the PayPal functions in `api/`).

## Try it on any phone

Anyone can use the web version on an iPhone or Android phone, with nothing to install: open https://sable-booking.vercel.app in Safari or Chrome, then tap **Share > Add to Home Screen** (iPhone) or **Install app** (Android). It then opens full screen from its own icon, like an installed app.

On Android you can also install the real app: download it from https://taje-app-downloads.vercel.app, open the file and tap **Install**.

## Expo Go on your own phones, with no computer running

`.github/workflows/expo-go.yml` publishes the app to your Expo account on every push to `main`, for Android and iPhone. It needs one repository secret, `EXPO_TOKEN`, an access token made at expo.dev under **Account settings > Access tokens**. Until that secret exists, the workflow does nothing.

After a run, open its summary on the **Actions** tab and scan the code for your phone with Expo Go (Android) or the Camera app (iPhone). Expo Go has to be signed in to the same Expo account, because since May 2026 it only opens your own projects.

## On an iPhone

The app is built for iOS as well as Android (bundle id in `app.json`). There is no Mac needed for either route.

**1. Free, for trying it out: Expo Go**

1. Install **Expo Go** from the App Store on the iPhone.
2. On a computer with Node.js, on the same Wi-Fi as the phone:
   ```bash
   npm ci
   npx expo start
   ```
3. On a physical iPhone, Expo Go only opens projects from the Expo account it is signed in to. So sign in to Expo Go with your Expo account, and run `npx expo login` with the same account on the computer before `npx expo start`.
4. Scan the QR code with the iPhone camera. The app opens in Expo Go and runs while the computer is on.

Expo Go is for the developer's own testing: it can't share the app with other people.

Reminders and adding bookings to the iPhone calendar work in Expo Go.

**2. A real installable iPhone app: EAS Build**

This needs a free Expo account and an Apple Developer Program membership (US$99 a year). Expo's free plan includes 15 iOS builds a month, built in Expo's cloud.

```bash
npm install -g eas-cli
eas login
eas init
eas device:create        # register the iPhone for test installs
eas build -p ios --profile preview
```

`eas build` asks you to sign in to your Apple developer account and creates the certificates. When the build finishes, open its link on the iPhone to install. For TestFlight or the App Store, use `--profile production` and then `eas submit -p ios`.

## Checks
`npm test` runs the unit tests, `npm run lint` and `npm run format:check` run ESLint and Prettier, and `npm run typecheck` runs TypeScript.
With `TEST_DATABASE_URL` set, `npm test` also runs the server tests against a real Postgres: sign-up and sign-in, hashed passwords and tokens, the sign-in limit, server-side prices, the double-booking guard (including two people racing for one time), ownership, the 2-hour rule, refunds, PayPal reuse, and the venue view.
GitHub Actions runs all four on every push to main, with a Postgres 16 service for the server tests (the CI badge above).

## Licence

All rights reserved. Copyright (c) 2026 Tajé Pierre André Thomas. The code is published so people can read it; copying, modifying, distributing or using it needs his written permission. See [LICENSE](LICENSE).

# Sable · salon and clinic booking (concept app)

Find a salon, barber, spa or clinic, pick services and a stylist, choose a free time, pay a deposit and get reminders, all in one React Native codebase for **Android, iPhone and web**.
Concept project by **Taje Thomas**. Every business, person and review is made up, and checkout is simulated: no card details are collected and no money moves.

| Explore | Business | Pick a time | Checkout | Booked | Bookings | Profile |
|---|---|---|---|---|---|---|
| ![Explore](docs/screenshots/01-explore.png) | ![Business](docs/screenshots/02-business.png) | ![Time](docs/screenshots/03-time.png) | ![Checkout](docs/screenshots/04-checkout.png) | ![Booked](docs/screenshots/06-booked.png) | ![Bookings](docs/screenshots/07-bookings.png) | ![Profile](docs/screenshots/10-profile.png) |

## Features
- **Explore**: search by service, place or area, category chips, "next up" appointment, top-rated carousel, and a live "next free slot" badge on every card
- **Business pages**: services with durations and prices (pick several), team, reviews, opening hours, deposit and cancellation policy, favourites
- **Real availability logic**: 15-minute start times that fit the whole visit before closing, skip closed days, avoid other customers' bookings and your own, per stylist or "Anyone"
- **Mock in-app payment**: deposit or pay in full with demo cards, pay at the venue where the place allows it, processing state, receipt with reference code
- **Reminders**: local notifications 1 day, 2 hours or 30 minutes before (your choice), cancelled or moved automatically when the booking changes
- **Calendar**: add to the phone calendar (expo-calendar) or download an .ics file on the web; optional auto-add for every new booking
- **Manage bookings**: month calendar with dots, upcoming and past lists, reschedule into a new free slot, cancel with the refund rules applied, book again
- Light theme, haptics, safe areas, deep-link-safe back navigation, everything saved on the device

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
| State | React context store persisted with AsyncStorage |
| Native APIs | expo-notifications (scheduled local reminders, Android channel), expo-calendar, expo-haptics, expo-linear-gradient |
| Builds | GitHub Actions APK workflow, EAS profiles, static web export |

## Project layout
```
src/
  app/          (tabs)/index · bookings · profile · business/[id] · book · checkout · booking/[id]
  components/   BizCard, BookingCard, ui (buttons, stars, avatars, gradient art)
  lib/          data.ts (sample places), slots.ts (availability), store.tsx, reminders.ts, calendar.ts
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
- Web preview: `npx expo export -p web` (a `vercel.json` is included).

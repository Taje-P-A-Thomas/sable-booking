# Sable · salon and clinic booking (concept app)

![CI](https://github.com/Taje-P-A-Thomas/sable-booking/actions/workflows/ci.yml/badge.svg)

Find a salon, barber, spa or clinic, pick services and a stylist, choose a free time, pay a deposit and get reminders, all in one React Native codebase for **Android, iPhone and web**.
Concept project by **Taje Thomas**. Every business, person and review is made up, and checkout is simulated: no card details are collected and no money moves.

| Explore | Business | Pick a time | Checkout | Booked | Bookings | Profile |
|---|---|---|---|---|---|---|
| ![Explore](docs/screenshots/01-explore.png) | ![Business](docs/screenshots/02-business.png) | ![Time](docs/screenshots/03-time.png) | ![Checkout](docs/screenshots/04-checkout.png) | ![Booked](docs/screenshots/06-booked.png) | ![Bookings](docs/screenshots/07-bookings.png) | ![Profile](docs/screenshots/10-profile.png) |

## Features
- **Maps:** every place shows its spot on a free OpenStreetMap map, with a Directions button that opens Google Maps; price levels ($ to $$$) shown per place.
- **Design:** Editorial style with serif headings and a new arch logo. New app icon, splash screen and web icon to match (Dec 2026).
- **Motion:** screens slide in, lists and cards ease in one after another, and buttons spring under your finger. Picking a staff member with nothing left that day jumps to their next free day.
- **Accessibility:** every text colour meets WCAG AA contrast, every input, switch and photo has a label a screen reader can read, tap targets are at least 32 points, and no text is smaller than 11 points. Checked with axe-core during development.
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
GitHub Actions runs all four on every push to main (the CI badge above).

## Licence

All rights reserved. Copyright (c) 2026 Tajé Pierre André Thomas. The code is published so people can read it; copying, modifying, distributing or using it needs his written permission. See [LICENSE](LICENSE).

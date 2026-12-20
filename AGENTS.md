# Monte Vista Shuttle Bus PWA (`bus-schedule`)

## Overview

A zero-dependency, offline-first Progressive Web App (PWA) for the **Monte Vista (翠擁華庭)** residential shuttle bus service (schedule effective `2023-12-01`). Built with vanilla HTML5, CSS3, and native ES Modules with no build step or runtime dependencies.

The app detects the user's current local time and day of the week to show the next bus departure, live countdown, following buses, and the full AM/PM timetable across destination tabs.

## Routes & Schedules

Defined in `js/schedules.js` (`ROUTES`, `NOTICES`, `I18N`):

- **University & Sunshine City (`university` / `新港城及大學線`)** — **Daily**:
  - `mv-to-uni` (`Monte Vista → University` / `翠擁華庭 → 大學站`): 45 `weekday` trips and 42 `saturday` / `sunday` (Saturday, Sunday & Public Holiday) trips, via Sunshine City (drop-off only; est. +6 min to Sunshine City, +16 min to University Station).
  - `uni-to-mv` (`University → Monte Vista` / `大學站 → 翠擁華庭`): 45 `weekday` trips and 42 `saturday` / `sunday` trips, via Sunshine City (pick-up & drop-off; est. +10 min to Sunshine City, +16 min to Monte Vista).
  - `sc-to-mv` (`Sunshine City → Monte Vista` / `新港城 → 翠擁華庭`): 45 `weekday` trips and 42 `saturday` / `sunday` trips, departing from University Station (+10 min after `uni-to-mv`; est. +6 min to Monte Vista).
- **Diamond Hill (`diamond-hill` / `鑽石山線`)** — **Daily**:
  - `mv-to-dh` (`Monte Vista → Diamond Hill` / `翠擁華庭 → 鑽石山`): 17 `weekday`, 11 `saturday`, and 10 `sunday` (Sunday & Public Holiday) trips.
  - `dh-to-mv` (`Diamond Hill → Monte Vista` / `鑽石山 → 翠擁華庭`): 12 `weekday`, 5 `saturday`, and 8 `sunday` trips.

## Core Features

- **Destination Tabs**: Top-level tab switcher (`University & Sunshine City` and `Diamond Hill`) with route-specific accent themes (teal `#0f766e` / `#2dd4bf` and indigo `#3730a3` / `#818cf8`).
- **Live Local Time & Countdown**: Ticks every 1 second and refreshes immediately on `visibilitychange`, displaying the next departure, remaining time, urgency highlight (`<= 5 min`), recent departure notice (`< 60s`), progress bar, estimated stop arrivals, and upcoming trips.
- **Auto Day-Type Detection + Manual Override**: Automatically selects `weekday`, `saturday`, or `sunday` from the system date, with a manual selector (merged `Sat, Sun & Holiday` / `星期六、日及公眾假期` pill on the University line; separate `Saturday` and `Sun & Holiday` pills on Diamond Hill) and **Reset to Today** button (useful for Hong Kong public holidays falling on weekdays).
- **Empty / After-Hours States**: Shows the next calendar service day and first departure time when service has ended for the day or when viewing a Mon–Fri-only route on a weekend.
- **Bilingual UI (`EN` / `繁體`) & Responsive Theme**: Supports English and Traditional Chinese, automatic light/dark mode (`prefers-color-scheme`), `localStorage` persistence for route/direction/language, and `beforeinstallprompt` PWA installation.
- **Time-Slot Notifications & Alerts**: Tap any upcoming timetable slot (or the bell button in the departure card) to schedule a local browser/Service Worker notification 5 minutes before departure (clamped to departure time if less than 5 min away), with in-app toast fallback, an Active Alerts list, and Service Worker `push` + `notificationclick` handlers.
- **Closest Stop & Offline Walking ETA**: Tap **Locate** in the header (or auto-detect when geolocation permission is already granted) to switch to the closest shuttle stop (`Monte Vista`, `Sunshine City`, `University Station`, or `Diamond Hill`), displaying Haversine + `1.25×` urban walking time, live catchability pacing (`At stop`, `Leave in X min`, `Leave now`, or `Tight` with the next catchable bus), and a Google Maps walking directions link.
- **Official Rules & Contact**: Collapsible rules panel with a clickable `tel:21873255` link for the 24-hour Security Control Room.

## File Structure

- `index.html` — App shell, header clock/controls, destination tabs, departure panel (`heroCard`, direction selector, notices), and full timetable container.
- `styles.css` — Responsive layout, route-scoped CSS variables, light/dark mode styling, departure card skyline styling, and AM/PM timetable grid.
- `js/schedules.js` — Stop coordinates (`STOPS`), schedule datasets (`ROUTES`), official rules (`NOTICES`), and bilingual UI strings (`I18N`).
- `js/logic.js` — Pure schedule, countdown, reminder, and location functions (`parseTimeToSeconds`, `addMinutesToTime`, `getDayTypeForDate`, `getDayOptionsForRoute`, `getDayLabelKeyForRoute`, `findNextServiceDay`, `computeBusState`, `formatCountdown`, `formatNextServiceLabel`, `formatClock`, `getLocalDateKey`, `buildReminderId`, `createReminder`, `pruneReminders`, `findDueReminders`, `calculateDistanceMeters`, `estimateWalkTime`, `formatDistance`, `findClosestStop`, `resolveRouteForStop`, `computeCatchability`).
- `js/app.js` — UI state management, DOM rendering, 1-second timer, `localStorage` persistence, `beforeinstallprompt` install button, and Service Worker registration with `controllerchange` reload.
- `manifest.webmanifest` — Standalone PWA manifest using relative (`./`) paths.
- `sw.js` — Service Worker (`CACHE_NAME = 'mv-shuttle-v8'`) using network-first with cache fallback, precached static assets (`PRECACHE_ASSETS`), and `push` / `notificationclick` handlers.
- `icons/` — App and UI SVG/PNG assets (`icon.svg`, `harbour.svg`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `apple-touch-icon.png`).
- `tests/schedule.test.mjs` — Node built-in test suite verifying trip counts, ascending `HH:MM` formatting, `+10 min` stop offset, `computeBusState` edge cases, and countdown formatting.

## Local Development & Testing

ES Modules and Service Worker registration require serving over HTTP (not `file://`):

```sh
python3 -m http.server 8789 --bind 127.0.0.1
```

Then open `http://127.0.0.1:8789/`.

Run the unit test suite (requires Node.js):

```sh
node --test tests/schedule.test.mjs
```

## Maintenance Conventions

- Keep `js/logic.js` pure and DOM-free so `tests/schedule.test.mjs` can run directly in Node without browser mocks.
- Keep `PRECACHE_ASSETS` in `sw.js` in sync whenever static assets are added, renamed, or removed, and bump `CACHE_NAME` when old caches need to be evicted.
- Keep all URLs in `index.html`, `manifest.webmanifest`, and `sw.js` relative (`./`) so the app works from both root domains and subpaths (such as GitHub Pages).
- Update `tests/schedule.test.mjs` whenever departure times or trip counts change in `js/schedules.js`.

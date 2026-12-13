# Architecture

## Overview

Smart Parking is a static, single-page application. It uses semantic HTML, modular JavaScript, CSS, browser `localStorage`, and browser `sessionStorage` for the active account.

## Source layout

- `index.html`: application landmarks and navigation.
- `styles.css`: responsive design and accessible components.
- `data/sample.json`: initial lots, spaces, and demo accounts.
- `src/data/store.js`: the only application data layer.
- `src/logic/`: pure overlap, booking, price, distance, filter, and plate rules.
- `src/app.js`: route, UI, sensor simulator, booking, admin, and chart orchestration.
- `test/logic.test.js`: Node unit tests.

## Data flow

1. `store.js` loads `data/sample.json` on first use.
2. Subsequent changes are saved through `store.js` to `localStorage`.
3. UI modules call store methods and pure logic functions.
4. Bookings are created through one `checkAndSaveBooking` function, which validates booking rules and overlap before saving.
5. Sensor simulation updates only space status fields and occupancy log entries.

## Map

Leaflet is loaded from its CDN. OpenStreetMap supplies map tiles. The app detects load failures and switches to the list view with an announced fallback message.

## Security and privacy boundary

Passwords are salted and hashed with Web Crypto SHA-256. Real authentication or server-side authorization is outside this prototype. The UI and routes enforce demo roles, but browser data is not a security boundary.

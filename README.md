# Smart Parking

A plain HTML, CSS, and JavaScript parking prototype for Helsinki, Finland. It runs without a framework or build step and stores demo state in browser `localStorage`.

## Run locally

Because ES modules and `fetch` require HTTP, serve the project folder:

```powershell
cd "c:\Users\Code-X\Desktop\software engineering\Talha\Project"
npx serve .
```

Open the URL printed by `serve` (normally `http://localhost:3000`).

## Demo accounts

| Role   | Email             | Password     |
| ------ | ----------------- | ------------ |
| Driver | `driver@demo.com` | `Driver123!` |
| Admin  | `admin@demo.com`  | `Admin123!`  |

## Checks

```powershell
npm test
npm run lint
npm run format
```

The demo map uses Leaflet and OpenStreetMap from CDNs. If either is unavailable, the application presents a list fallback.

## Privacy

The application stores only the license plate entered for a booking. Names and email addresses are account details, not occupancy log fields. Plates are removed 30 days after a booking ends.

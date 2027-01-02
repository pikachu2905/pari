https://pikachu2905.github.io/web-dev-102.github.io/

# TripWise — Smart Travel Planner

TripWise is a single-page, data-driven travel planning web application built with **HTML5, CSS3, and vanilla JavaScript**. It combines live remote API data (geocoding, real-time weather, 7-day forecasts, and currency exchange rates) with persistent user-created trips, day-wise itineraries, and budget analytics stored in `LocalStorage`.

## Problem Statement

Travelers often juggle multiple tabs to check destination weather, calculate exchange rates, compare candidate cities, and plan daily itineraries without double-booking activities or blowing their budget. TripWise unifies these workflows inside a responsive single-page application that requires no login, no backend database, and no full-page refreshes.

## Features Implemented

### Core / Mandatory Features
- **Destination Search & Selection** via Open-Meteo Geocoding API with loading, empty, and error/retry states.
- **Weather Dashboard** showing current temperature, condition label, icon, wind speed, humidity, rain probability, sunrise/sunset, condition-themed styling, and a **7-day forecast**.
- **Destination Details & Live Local Time** displaying country, region, coordinates, timezone, population, and a live-ticking local clock using `Intl.DateTimeFormat`.
- **Currency Converter** powered by Frankfurter API with validation, currency swap, disabled button during fetch, exchange rate & inverse rate display, rate date, and error retry.
- **Day-Wise Itinerary Builder** supporting full CRUD (add, edit, view details, delete) with categories (`Sightseeing`, `Food`, `Shopping`, `Adventure`, `Transport`, `Hotel`, `Other`), date & category filtering, start-time sorting, daily cost subtotals, and activity counts.
- **Budget Management** automatically updating total budget, amount spent, remaining balance, daily average, percentage-used progress bar, and category spending breakdowns whenever activities change.
- **Saved Trips Management** (create, open, edit, rename, change dates, add/remove destinations, delete, and reopen across page refreshes).
- **LocalStorage Persistence** with safe JSON parsing and graceful recovery from invalid/corrupted stored data.
- **Complete State Coverage** with skeleton loaders, error panels with Retry actions, empty states, and accessible toast notifications.

### Advanced Features
- **Debounced Search** (`350ms`) with **Request Cancellation (`AbortController`)** so stale search responses never overwrite newer results.
- **Destination Comparison** fetching two cities in parallel (`Promise.allSettled`) with independent loading/error/retry states, live currency rate between the two destinations, and 7-day temperature range bars.
- **Overlapping Activity Detection** warning in real time inside the activity modal, flagging conflicting cards, and showing a summary conflict alert banner.
- **Drag-and-Drop Itinerary Rescheduling** to move activity cards between day groups.
- **Multiple Destinations per Trip** with inline tag management.
- **Export Trip / Full Backup (JSON)** and **Import Backup (JSON)**.
- **Print Itinerary** with dedicated `@media print` stylesheet (`css/print.css`).
- **Dark Mode & Temperature Unit Toggle (`°C / °F`)** persisted in LocalStorage.
- **Weather-Based Travel Suggestions** generated dynamically from current temperature, rain probability, wind speed, and WMO weather codes.
- **Favourite Destinations** & **Duplicate Trip** functionality.
- **Keyboard Shortcuts**: `/` or `Ctrl+K` focuses search; `Escape` closes modals, dropdowns, and mobile drawer.

## APIs Used

| API | Purpose | Key Required | Documentation |
|---|---|---|---|
| **Open-Meteo Geocoding API** | Search cities, coordinates, timezones, population | No | https://open-meteo.com/en/docs/geocoding-api |
| **Open-Meteo Weather API** | Current weather, rain probability, sunrise/sunset, 7-day forecast | No | https://open-meteo.com/en/docs |
| **Frankfurter Currency API** | Live currency list & exchange-rate conversion | No | https://www.frankfurter.dev/ |

## How to Run the Project

No build tools, package managers, or API keys are required.

1. **Direct open:** Open `index.html` in any modern browser (Chrome, Edge, Firefox, Safari). Modular classic scripts are used so it works smoothly on both `file://` and HTTP servers without CORS module errors.
2. **Local server (optional):**
   ```bash
   python -m http.server 8000
   ```
   Then visit `http://localhost:8000`.
3. **Quick tour:** Click **Load Sample Paris Trip** on the Dashboard or Saved Trips view to immediately inspect a populated 5-day itinerary, budget analytics, and live Paris weather.

## Project Architecture

```text
├── index.html          # Semantic SPA shell (header, sidebar, workspace, bottom nav, modal, toasts)
├── css/
│   ├── styles.css      # Light/dark design tokens, layout, cards, responsive breakpoints
│   └── print.css       # Clean print-friendly itinerary layout
└── js/
    ├── config.js       # API URLs, WMO codes, categories, currencies, popular destinations
    ├── utils.js        # HTML escaping, date/time, clocks, overlap detection, budget math, exports
    ├── icons.js        # Crisp inline SVG UI & weather icons
    ├── storage.js      # Safe LocalStorage load/save/clear with schema sanitization
    ├── validation.js   # Form validation rules (search, currency, budget, activity, trip)
    ├── state.js        # Central application state object
    ├── api.js          # Fetch wrappers for Open-Meteo & Frankfurter with AbortSignal support
    ├── render.js       # Dynamic DOM templates for all 6 views, modals, skeletons, states, toasts
    ├── actions.js      # Async workflows, parallel requests, CRUD operations
    ├── events.js       # Event delegation, debounced inputs, keyboard shortcuts, drag-and-drop
    └── app.js          # App entry point and live destination clock ticker
```

### Technical Explanations

- **DOM Manipulation:** All dynamic sections (search results, destination hero, weather cards, 7-day forecast, currency converter output, saved trips, itinerary day groups, activity cards, budget charts, comparison tables, modals, skeletons, and toasts) are dynamically rendered from central state via `js/render.js`, with HTML escaping on every user/API string to prevent XSS.
- **Event Delegation:** Zero inline HTML event handlers are used. `js/events.js` binds delegated `click`, `input`, `change`, `submit`, `keydown`, and drag-and-drop listeners using `data-action`, `data-nav`, `data-trip-id`, and `data-activity-id` attributes.
- **Asynchronous JavaScript:** All external calls use `async/await` with `fetch`. `AbortController` cancels in-flight search/weather/currency requests when users type or switch cities quickly. Destination selection and side-by-side comparison coordinate concurrent requests with `Promise.allSettled` so one failure does not break the entire view.
- **LocalStorage Separation:** Remote API data (weather, exchange rates) lives in application state and refreshes on demand; user-created data (trips, activities, budgets, favourites, theme, settings, last selected destination) persists under `tripwise_app_data_v1` in `LocalStorage` inside `try/catch` blocks that sanitize entries and recover cleanly from corrupted JSON.
- **Validation & Error Handling:** Every form validates required fields, numeric constraints, date ranges, and start/end time ordering (`endTime > startTime`). Failed API requests show actionable error panels with **Retry** buttons.

## Responsive Behaviour

- **Desktop (`> 1120px`):** Sticky header, left sidebar rail, multi-column dashboard grid, 7-column forecast row, side-by-side comparison grid.
- **Tablet (`820px – 1120px`):** Stacked dashboard hero panels and horizontally scrollable 7-day forecast strip.
- **Mobile (`< 820px`):** Slide-out sidebar drawer plus fixed bottom navigation bar, vertically stacked weather/budget/activity cards, responsive modals, touch-friendly controls, and wrapping long destination names.

## Known Limitations

- Requires an active internet connection for live geocoding, weather, and currency API data (saved trips, itineraries, and budgets still work offline).
- Data is stored locally in the browser; clearing browser storage removes trips unless exported as JSON first.
- Activity costs share the active trip's selected budget currency (automatic per-activity multi-currency conversion is not yet enabled).
- Frankfurter API covers major global currencies; smaller/regional currencies fall back gracefully with a clear error message.

## Future Improvements

- Interactive Leaflet/OpenStreetMap map view for plotted itinerary stops.
- Per-activity multi-currency cost entry converted automatically into the trip's base currency.
- Intra-day drag-and-drop reordering with automatic time slot shifting.
- Offline Service Worker caching for recently viewed weather forecasts.

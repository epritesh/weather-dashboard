# Weather Dashboard

A responsive dashboard concept for checking forecasts by city with clean data visuals.

## Snapshot
- Stack: React + Vite + Tailwind CSS + OpenWeather API
- Purpose: practise data fetching, error states, and responsive cards
- Status: Search, saved locations, and forecast visualisations in place

## Features
- Debounced city search with mock fallback data and pinned locations persisted locally.
- Current conditions card with detailed metrics, sunrise/sunset, and quick pin toggle.
- Hourly strip (next 12 hours) and seven-day outlook powered by the One Call API.
- Loading skeletons, error banners, and demo mode to ensure graceful UX without a key.

## Development

```bash
npm install
npm run dev
```

The project inherits shared ESLint and Prettier settings from the workspace root. Run `npm run lint` before committing new code.

## Environment

Copy `.env.example` to `.env` and add your OpenWeather API key:

```bash
cp .env.example .env
echo "VITE_OPENWEATHER_KEY=your_api_key" >> .env
```

Without a key, the dashboard runs in mock mode so you can iterate on the UI offline.

## TODO
- [ ] Plot hourly and multi-day trends with a chart library
- [ ] Add unit conversions (°F/mph) and accessibility polish for charts
- [ ] Prepare deployment pipeline to Vercel or Netlify
- [ ] Write integration tests for API hooks

## Notes
Use this space to jot down API quirks, UI inspiration, or testing ideas before coding.

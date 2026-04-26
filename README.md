# Earthquake Analysis Platform — Project Log

This is a personal reference document. It records what has been built, how it works, and why decisions were made. Not a setup guide.

---

## What this project is

A full-stack seismological analysis tool. The backend computes seismic statistics from earthquake catalogs. The frontend visualises them on a map and time-series charts. The goal is to explore spatial and temporal patterns in seismicity — b-value, fractal dimension, hazard classification — and detect potential precursory signals before large earthquakes.

---

## How to run

```bash
# Backend
uvicorn backend.main:app --reload

# Frontend
cd frontend && npm run dev
```

Vite proxies `/api/*` → `http://localhost:8000` so no CORS config is needed in dev.

---

## Project structure

```
backend/
  main.py          — all FastAPI endpoints and seismic math
  models.py        — all Pydantic request/response models
  requirements.txt — pinned Python deps

frontend/
  src/
    App.jsx                        — tab bar + shared catalog state
    api.js                         — all axios calls to the backend
    index.css                      — Tailwind + Leaflet CSS
    leafletIconFix.js              — fixes Leaflet marker icons in Vite

    views/
      SpatialAnalysisView.jsx      — the full Spatial Analysis tab
      PrecursorMonitorView.jsx     — the full Precursor Monitor tab

    components/
      Sidebar.jsx                  — region selector, CSV upload, analysis results
      EarthquakeMap.jsx            — Leaflet map with circle markers + spatial mode
      MagnitudeChart.jsx           — Gutenberg-Richter plot (Plotly)
      CorrelationChart.jsx         — correlation integral log-log plot (Plotly)
      PrecursorMonitor.jsx         — timeseries controls bar
      D2TimeseriesChart.jsx        — D2 over time (Plotly)
      BValueTimeseriesChart.jsx    — b-value over time (Plotly)
      AnomalyDetectionSummary.jsx  — per-mainshock anomaly cards
      ValidationMode.jsx           — historical event presets + Load & Analyze

    data/
      validationPresets.js         — bounding boxes and literature for 4 historical events

    utils/
      haversine.js                 — great-circle distance + radius filter
      exportCsv.js                 — browser CSV download utility
      mainshockOverlays.js         — shared Plotly shapes/annotations for mainshock lines
      anomalyDetection.js          — pure function: detect precursory anomalies per mainshock
```

---

## Backend endpoints

### GET /catalog

Fetches earthquake events from the USGS FDSN API.

Parameters: `minlat`, `maxlat`, `minlon`, `maxlon`, `starttime`, `endtime`, `minmagnitude`

Returns a list of events: `id`, `latitude`, `longitude`, `depth`, `magnitude`, `time` (Unix ms).

---

### POST /upload

Accepts a CSV file with columns `latitude`, `longitude`, `depth`, `magnitude`, `time`. Parses with pandas. Returns the same shape as `/catalog`. Time can be Unix ms integers or any string parseable by pandas.

---

### POST /analyze

Takes a list of `{ latitude, longitude, magnitude }` events plus an optional `windows` list for spatial sub-regions.

Computes:
- **Mc** — magnitude of completeness via MAXC (peak of 0.1-bin frequency histogram)
- **b-value** — Aki (1965) MLE: `b = log10(e) / (mean_mag - Mc)`
- **D2** — correlation fractal dimension via the correlation integral. Pairwise haversine distances → C(r) for 40 log-spaced r values → OLS slope of log C(r) vs log r in the [1, 500] km scaling regime
- **hazard_classification** — High (b < 0.8 AND D2 > 1.4), Moderate (either), Low (neither)
- **d2_b_relationship** — if ≥2 windows provided, fits D2 = X*b + Y by OLS across windows

---

### POST /timeseries

Slides a time window across the catalog and computes b and D2 per window.

Parameters:
- `events` — list of `{ latitude, longitude, magnitude, time }` (time in Unix ms)
- `window_days` — window width (default 90)
- `step_days` — step between windows (default 30)
- `min_events` — skip windows with fewer events (default 30, but presets use 5)
- `mainshock_magnitude` — events at or above this are returned separately (default 5.5)

Returns:
- `windows` — list of `{ window_center_date, b_value, d2, n_events }`
- `mainshocks` — list of `{ time, magnitude, latitude, longitude }`

Note on sparse catalogs: if `min_events` is too high relative to catalog density, all windows get skipped and the chart is blank. For regional catalogs (e.g. Nepal M≥2.5), use `min_events: 5`.

---

## Frontend — Spatial Analysis tab

The left sidebar has:
- **Preset region buttons** — Himalaya, Peninsular India, Andaman & Nicobar, Kutch. Each fills the bounding box and sets dates to the last 10 years, M≥2.5.
- **Region selector** — manual lat/lon/date/magnitude inputs with validation.
- **CSV upload** — parses via `/upload`.
- **Spatial Analysis Mode toggle** — when on, clicking the map draws a circle of adjustable radius (50–500 km slider). Events inside are highlighted white. The circle auto-calls `/analyze` and shows local b, D2, hazard in the sidebar.
- **Window History table** — records every spatial circle analysis. Columns: lat, lon, radius, b, D2, n events, hazard zone.
- **Download CSV button** — exports the history table as `spatial_analysis_YYYY-MM-DD.csv`.
- **Analyse All button** — runs `/analyze` on the full loaded catalog.
- **Global Analysis results** — b-value hero number, Mc/D2/event count stat cards, hazard badge.

The right area has:
- **Leaflet map** — circle markers coloured by magnitude (green < M4, orange M4–5, red ≥ M5). Click a marker for a popup with magnitude, depth, time, coordinates. Map flies to the bounding box of new data. Legend in bottom-right corner.
- **Two Plotly charts side by side** — Gutenberg-Richter plot (log cumulative count vs magnitude, with fitted G-R line and Mc marker) and Correlation Integral plot (log C(r) vs log r, with fitted slope line and D2 annotated).

When a spatial circle is active, the charts update to show only the events inside the circle.

---

## Frontend — Precursor Monitor tab

Controls bar (sticky at top):
- Window days, Step days, Min events/window, Mainshock threshold M≥ inputs
- **Run Time-Series Analysis** button — posts loaded events to `/timeseries`
- **Validation Mode** (collapsible) — dropdown of 4 historical earthquakes. Selecting one shows the region summary and a literature reference box. **Load & Analyze** fetches the catalog and immediately runs the timeseries in one click.

Results area (scrollable):
- Summary row: windows computed, mainshocks identified, Reset zoom button
- **Two Plotly charts side by side** (420px height, explicit pixel size so Plotly renders correctly):
  - D2 over time — teal line, orange dotted hazard threshold at D2=1.4, red dashed vertical lines at mainshock dates with M labels
  - b-value over time — orange line, yellow dotted stress threshold at b=0.8, same mainshock markers
  - Both charts share the same x-axis range. Zooming either one updates the other via `onRelayout` → shared `xRange` state in the view.
- **Anomaly Detection summary** — for each mainshock, checks if D2 < 1.4 or b < 0.8 in the 90-day window before the mainshock. Red alert card if yes, grey card if no.

---

## Validation presets

Four historical earthquakes with pre-filled bounding boxes, 5-year catalog windows, and literature summaries:

| Event | Region | Mainshock date | min_events |
|---|---|---|---|
| 2015 Nepal Gorkha M7.8 | 26–30°N, 80–88°E | 2015-04-25 | 5 |
| 2001 Bhuj M7.6 | 21–25°N, 68–73°E | 2001-01-26 | 5 |
| 2005 Kashmir M7.6 | 33–37°N, 72–76°E | 2005-10-08 | 5 |
| 2023 Turkey-Syria M7.8 | 36–39°N, 36–40°E | 2023-02-06 | 5 |

`min_events` is set to 5 for all presets because these are sparse regional catalogs. The default of 30 would skip every window.

---

## Known issues / things to watch

- **USGS 20k event limit** — queries returning more than 20,000 events may be silently truncated or error. Keep date ranges to 5 years or less for active regions.
- **Sparse catalogs → 0 windows** — if the catalog has few events per 90-day window and `min_events` is too high, the timeseries returns empty. Lower `min_events` or reduce `window_days`.
- **D2 computation is O(N²)** — pairwise distances for N events. Fine up to ~500 events per window. Slow for very dense catalogs.
- **Plotly chart height** — charts need an explicit pixel height (`style={{ height: '420px' }}`). Using `flex-1` or `h-full` inside a scroll container gives Plotly zero height to render against.

---

## Seismic math reference

**b-value (Aki MLE)**
```
b = log10(e) / (mean_magnitude - Mc)
```
Low b (< 0.8) → high stress, fewer small quakes relative to large ones.

**Magnitude of completeness (MAXC)**
Peak of the 0.1-bin magnitude frequency histogram. Below Mc the catalog is incomplete.

**Correlation fractal dimension D2**
```
C(r) = (pairs within distance r) / total_pairs
D2 = slope of log C(r) vs log r  [fitted in 1–500 km regime]
```
High D2 (> 1.4) → seismicity spread over a 2D area. Low D2 → clustered along a line/fault.

**Hazard classification**
- High: b < 0.8 AND D2 > 1.4
- Moderate: b < 0.8 OR D2 > 1.4
- Low: neither

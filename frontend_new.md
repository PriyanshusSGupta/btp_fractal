# Fractal Seismicity Analyzer — Frontend Rebuild Plan

This document is for the **frontend agent only**. The backend is already built and running. Do not touch anything in `backend/`. Do not create edge functions, Supabase functions, or any server-side code. All computation happens in the existing FastAPI backend.

---

## What already exists (do not delete or break)

```
frontend/
  src/
    api.js                  ← all axios calls — keep this file, only extend if needed
    App.jsx                 ← currently has 3 tabs; will be replaced
    main.jsx                ← entry point, keep as-is
    index.css               ← rewrite for new color tokens
    leafletIconFix.js       ← keep, import in main.jsx as before
    views/                  ← replace contents, keep folder
    components/             ← replace contents, keep folder
    utils/
      haversine.js          ← keep untouched
      exportCsv.js          ← keep untouched
      anomalyDetection.js   ← keep untouched
      mainshockOverlays.js  ← keep untouched
    data/
      validationPresets.js  ← keep untouched
```

The existing `api.js` already exports every function you need:

| Function | Calls | Use for |
|---|---|---|
| `fetchCatalog(params)` | `GET /api/catalog` | USGS earthquake fetch |
| `fetchCatalogRiseq(params)` | `POST /api/catalog/riseq` | NCS India fetch |
| `uploadCsv(file)` | `POST /api/upload` | CSV upload |
| `analyzeEvents(events, windows?)` | `POST /api/analyze` | Compute b, Mc, D₂, hazard |
| `fetchTimeseries(events, opts)` | `POST /api/timeseries` | Sliding-window time series |
| `uploadFaultGeoJSON(file)` | `POST /api/fault-fractal` | Fault fractal analysis |

**Do not rewrite `api.js`**. Import from it directly.

---

## Backend API contracts (read-only reference)

### GET /api/catalog
Query params: `minlat`, `maxlat`, `minlon`, `maxlon`, `starttime` (ISO), `endtime` (ISO), `minmagnitude`
Returns: `EarthquakeEvent[]`
```js
// EarthquakeEvent shape
{ id: string, latitude: float, longitude: float, depth: float, magnitude: float|null, time: int|null }
// time is Unix ms
```

### POST /api/catalog/riseq
Query params: `start_time` (DD-MM-YYYY), `end_time` (DD-MM-YYYY), `region` (default `"I"`), `mag_min`, `mag_max`, `depth_min`, `depth_max`
**Note**: `api.js` `fetchCatalogRiseq()` already converts ISO → DD-MM-YYYY internally. Pass ISO dates to it.
RISEQ region codes: `I` India, `H` Himalaya, `PI` Peninsular India, `NE` Northeast India, `IG` Indo-Gangetic Plain, `AN` Andaman & Nicobar
Returns: `EarthquakeEvent[]`

### POST /api/upload
Body: `multipart/form-data`, field `file` (.csv)
Required CSV columns: `latitude`, `longitude`, `depth`, `magnitude`, `time`
Returns: `EarthquakeEvent[]`

### POST /api/analyze
Body: `{ events: [{latitude, longitude, magnitude}], windows?: [{name, events:[...]}] }`
Returns:
```js
{
  mc: float,
  b_value: float,
  event_count: int,        // events above Mc
  d2: float,
  correlation_integral: { r_km: float[], C_r: float[] },
  hazard_classification: "High Hazard Zone" | "Moderate Hazard Zone" | "Low Hazard Zone",
  d2_b_relationship: string | null   // "D2 = X*b + Y", only if ≥2 windows passed
}
```

### POST /api/timeseries
Body:
```js
{
  events: [{latitude, longitude, magnitude, time}],  // time in Unix ms
  window_days: 90,
  step_days: 30,
  min_events: 30,          // use 5 for sparse regional catalogs
  mainshock_magnitude: 5.5
}
```
Returns:
```js
{
  windows: [{
    window_center_date: "YYYY-MM-DD",
    b_value: float, d2: float, n_events: int,
    d2_rolling_mean: float, d2_rolling_std: float,
    b_rolling_mean: float,  b_rolling_std: float
  }],
  mainshocks: [{ time: int, magnitude: float, latitude: float, longitude: float }]
}
```

### POST /api/fault-fractal
Body: `multipart/form-data`, field `file` (.geojson or .json)
Returns:
```js
{
  fractal_dimension: float, r_squared: float,
  n_features: int, n_segments: int, grid_size: int,
  eps_values: float[], n_values: int[],
  log_inv_eps: float[], log_n: float[],
  fit_x: float[], fit_y: float[],
  features: GeoJSONFeature[],
  per_feature: [{...properties, d_local: float|null, n_boxes: int|null, skipped: bool, skip_reason?: string}]
}
```

---

## Visual design

**Japanese minimal** — white space, hairlines, no shadows, no gradients, no rounded corners beyond 2px.

### Color tokens — define in `src/index.css` as CSS variables

```css
:root {
  --bg:          #FFFFFF;
  --bg-muted:    #F0F0F0;
  --fg:          #111111;
  --fg-muted:    #666666;
  --rule:        #DDDDDD;
  --accent:      #111111;
  --marker-low:  #AAAAAA;   /* M < 4 */
  --marker-mid:  #555555;   /* M 4–5 */
  --marker-high: #111111;   /* M ≥ 5 */
  --hazard-high: #111111;
  --hazard-mod:  #555555;
  --hazard-low:  #AAAAAA;
}

.dark {
  --bg:          #000000;
  --bg-muted:    #111111;
  --fg:          #F5F5F5;
  --fg-muted:    #888888;
  --rule:        #2A2A2A;
  --accent:      #F5F5F5;
  --marker-low:  #555555;
  --marker-mid:  #AAAAAA;
  --marker-high: #F5F5F5;
  --hazard-high: #F5F5F5;
  --hazard-mod:  #AAAAAA;
  --hazard-low:  #555555;
}
```

Use these tokens via Tailwind arbitrary values (`bg-[var(--bg)]`) or inline styles. Do not hardcode hex values in components.

### Typography
- Font: Inter (add `<link>` preconnect to Google Fonts in `index.html`)
- Section labels: `text-[10px] font-semibold uppercase tracking-[0.15em]` — e.g. `01. DATA SOURCE`
- Metric values: `font-mono font-bold`
- All text via `text-[var(--fg)]` / `text-[var(--fg-muted)]`

### Layout
- Left rail: fixed `360px` wide, full-height scroll, `border-r border-[var(--rule)]`
- Right column: fluid, split vertically — map top half, charts bottom half (two charts side by side)
- Header: single row, `border-b border-[var(--rule)]`, `h-10`
- No box shadows. Dividers are `1px solid var(--rule)` only.
- Border radius: `rounded-sm` (2px) maximum, prefer `rounded-none`

---

## App structure

### Tabs (3)
Keep the same three tabs as the current app:
1. **Spatial Analysis** — main tab, full implementation below
2. **Precursor Monitor** — keep existing `PrecursorMonitorView.jsx` logic, restyle to match new design tokens
3. **Fault Fractal** — keep existing `FaultFractalView.jsx` logic, restyle to match new design tokens

Tab bar: thin `border-b border-[var(--rule)]`, active tab has `border-b-2 border-[var(--accent)]` underline, no background fill on active.

---

## Spatial Analysis tab — full spec

### Left rail sections

#### 01. DATA SOURCE
Two buttons: `USGS` and `NCS India`. Active button: `bg-[var(--accent)] text-[var(--bg)]`. Inactive: `border border-[var(--rule)] text-[var(--fg-muted)]`.

#### 02. REGION
Four preset buttons in a 2×2 grid:
```
Himalaya          Peninsular India
Andaman & Nicobar Kutch (Gujarat)
```
Clicking a preset fills the bounding box inputs below and sets dates to last 10 years, `minmagnitude=2.5`.

Preset bounding boxes (same as existing `Sidebar.jsx`):
- Himalaya: `minlat=26, maxlat=37, minlon=72, maxlon=97`
- Peninsular India: `minlat=8, maxlat=24, minlon=72, maxlon=88`
- Andaman & Nicobar: `minlat=6, maxlat=14, minlon=92, maxlon=94`
- Kutch (Gujarat): `minlat=22, maxlat=25, minlon=68, maxlon=72`

For USGS source: show `Min Lat / Max Lat / Min Lon / Max Lon` number inputs.
For NCS source: show a `Region` dropdown with options `I / H / PI / NE / IG / AN`.

#### 03. TIME WINDOW
- `Start Date` / `End Date` date inputs (ISO format displayed, `YYYY-MM-DD`)
- `Min Magnitude` number input (default `2.5`, step `0.1`)
- `[ FETCH ]` button — calls `fetchCatalog()` or `fetchCatalogRiseq()` depending on active source
- `[ UPLOAD CSV ]` button — file input, calls `uploadCsv(file)`
- After load: show event count badge — `1,496 events · M2.6–7.1` (compute min/max magnitude from loaded events)

#### 04. SPATIAL ANALYSIS
- Toggle: `▣ Enable circle` (checkbox or toggle switch)
- When enabled: radius slider `50–500 km`, default `150 km`, label shows current value
- When circle is placed on map: show `Centre: 28.123°N 84.456°E` and `Events in circle: 342`
- `[ ANALYZE ]` button — calls `analyzeEvents(inputs)` where `inputs` are events inside the circle (or all events if circle disabled), filtered to `magnitude != null`, mapped to `{latitude, longitude, magnitude}`
- Show loading state on button while request is in flight

#### 05. RESULTS
Show only after a successful `/api/analyze` response. Four metric rows:

```
b      0.92
Mc     3.1
D₂     1.74
N≥Mc   842
```

Each row: label left (`text-[var(--fg-muted)]`), value right (`font-mono font-bold text-[var(--fg)]`).

Hazard badge below metrics — text only, no fill, just a thin border:
- `HIGH HAZARD` — `border border-[var(--hazard-high)] text-[var(--hazard-high)]`
- `MODERATE HAZARD` — `border border-[var(--hazard-mod)] text-[var(--hazard-mod)]`
- `LOW HAZARD` — `border border-[var(--hazard-low)] text-[var(--hazard-low)]`

If `d2_b_relationship` is returned (non-null), show it below the badge in `font-mono text-xs text-[var(--fg-muted)]`.

Spatial window history table (same as existing): show after ≥1 spatial circle analysis. Columns: `Lat / Lon / r km / b / D₂ / N / Zone`. `[ Download CSV ]` button above table — uses existing `downloadCsv()` from `utils/exportCsv.js`.

---

### Right column

#### Map (top, ~55% height)
Use `react-leaflet`. Tile layer: `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`.

Circle markers colored by magnitude using CSS variables:
- `magnitude < 4` → `var(--marker-low)`
- `4 ≤ magnitude < 5` → `var(--marker-mid)`
- `magnitude ≥ 5` → `var(--marker-high)`
- Radius: `Math.max(4, magnitude * 2.8)` px

When spatial circle is active, events inside the circle get `color: var(--accent)`, `fillOpacity: 0.9`, `weight: 2`. Events outside get `fillOpacity: 0.3`.

Popup on marker click: `M {magnitude} · {depth} km · {time UTC} · {lat}, {lon}`.

Spatial circle: purple/violet dashed outline (keep existing `#a78bfa` — this is the one exception to the monochrome palette, for clear visual distinction of the analysis circle). Drag center to reposition; radius slider in sidebar resizes it. On map click (when circle mode active): place circle at clicked point, immediately filter events inside, update sidebar event count.

Fly to bounding box when new events load.

Magnitude legend: bottom-right corner, `bg-[var(--bg-muted)]`, shows three rows with colored dots.

#### Charts (bottom, ~45% height, side by side)

**Left: Gutenberg–Richter plot**
- x: magnitude bins, y: log₁₀(cumulative count ≥ M)
- Observed data: scatter markers, color `var(--fg)`
- Fitted G-R line: dashed line, color `var(--fg-muted)`
- Mc vertical marker: dotted line, annotated `Mc = X.X`
- b-value annotation top-right: `b = X.XX`

**Right: Correlation Integral plot**
- x: log₁₀(r km), y: log₁₀(C(r))
- Data line: `var(--fg)`
- Fitted slope line: dashed, `var(--fg-muted)`
- Scaling regime boundaries (1 km, 500 km): dotted vertical lines
- D₂ annotation: `D₂ = X.XX`

Both charts use the same Plotly dark/light theme driven by CSS variables. Pass these layout overrides to every `<Plot>`:
```js
{
  paper_bgcolor: 'transparent',
  plot_bgcolor:  'transparent',
  font: { family: 'Inter, sans-serif', color: 'var(--fg)' },
  xaxis: { gridcolor: 'var(--rule)', zeroline: false, linecolor: 'var(--rule)' },
  yaxis: { gridcolor: 'var(--rule)', zeroline: false, linecolor: 'var(--rule)' },
  margin: { t: 32, r: 16, b: 48, l: 56 },
}
```

Charts update when:
- A new `/api/analyze` response arrives (global or spatial)
- The spatial circle changes (re-analyze fires automatically)

---

## Precursor Monitor tab — restyle only

Keep all existing logic from `PrecursorMonitorView.jsx`, `PrecursorMonitor.jsx`, `D2TimeseriesChart.jsx`, `BValueTimeseriesChart.jsx`, `AnomalyDetectionSummary.jsx`, `ValidationMode.jsx`.

Changes:
- Replace hardcoded Tailwind color classes (`bg-gray-900`, `text-violet-400`, etc.) with CSS variable equivalents
- Tab/panel backgrounds → `bg-[var(--bg)]` / `bg-[var(--bg-muted)]`
- Borders → `border-[var(--rule)]`
- Primary action buttons → `bg-[var(--accent)] text-[var(--bg)]`
- Anomaly alert cards: keep red tint but use `border-red-600` (this is a semantic color, acceptable exception)
- Plotly chart layouts: apply the same transparent paper/plot bg overrides as above

Do not change any API calls, state logic, or anomaly detection math.

---

## Fault Fractal tab — restyle only

Keep all existing logic from `FaultFractalView.jsx`.

Changes:
- Same color token substitutions as Precursor Monitor
- The per-feature D color scale (blue→red gradient) is a data encoding — keep it as-is
- Plotly chart: apply transparent bg overrides

---

## Theme toggle

`src/theme/ThemeProvider.jsx`:
```jsx
// Reads 'theme' from localStorage (default 'light')
// Sets/removes 'dark' class on document.documentElement
// Exposes { theme, toggle } via context
```

`src/theme/ThemeToggle.jsx`:
- A single button in the header: shows `◐` (or a half-circle SVG)
- Calls `toggle()` from context
- No label text

---

## State management

Use a single React Context `src/state/SeismicStore.jsx`:

```js
// State shape
{
  source: 'usgs' | 'riseq',          // active data source
  bbox: { minlat, maxlat, minlon, maxlon },
  riseqRegion: 'I',
  starttime: string,                  // ISO YYYY-MM-DD
  endtime: string,
  minmagnitude: 2.5,
  events: EarthquakeEvent[],          // loaded catalog
  loading: bool,
  error: string | null,
  spatialMode: bool,
  radiusKm: 150,
  spatialCenter: { lat, lng } | null,
  spatialEvents: EarthquakeEvent[],   // events inside circle
  analysis: AnalyzeResponse | null,   // global analysis result
  spatialAnalysis: AnalyzeResponse | null,
  spatialLoading: bool,
  spatialHistory: SpatialHistoryRow[],
}
```

Actions (functions in context value):
- `setSource(s)`, `setBbox(b)`, `setDates(start, end)`, `setMinMag(m)`
- `fetchEvents()` — calls `fetchCatalog` or `fetchCatalogRiseq` based on `source`
- `uploadEvents(file)` — calls `uploadCsv`
- `runAnalysis()` — calls `analyzeEvents` on full `events` set
- `setCircle(center, radiusKm)` — updates circle, filters `spatialEvents`, triggers `runSpatialAnalysis()`
- `runSpatialAnalysis()` — calls `analyzeEvents` on `spatialEvents`

The `App.jsx` wraps everything in `<ThemeProvider><SeismicStore>`.

---

## File map — what to create / replace

### Create (new files)
```
src/theme/ThemeProvider.jsx
src/theme/ThemeToggle.jsx
src/state/SeismicStore.jsx
src/layout/AppShell.jsx
src/layout/SectionLabel.jsx
src/layout/Hairline.jsx
src/controls/DataSourceToggle.jsx
src/controls/RegionPresets.jsx
src/controls/BoundingBoxInputs.jsx
src/controls/RiseqRegionSelect.jsx
src/controls/DateRangePicker.jsx
src/controls/MinMagnitudeInput.jsx
src/controls/FetchButton.jsx
src/controls/CSVUploadButton.jsx
src/controls/EventCountBadge.jsx
src/controls/SpatialModeToggle.jsx
src/controls/CircleRadiusSlider.jsx
src/controls/AnalyzeButton.jsx
src/results/MetricRow.jsx
src/results/HazardZoneBadge.jsx
src/results/SpatialHistoryTable.jsx
src/map/LeafletMap.jsx
src/map/EarthquakeMarkerLayer.jsx
src/map/SpatialCircleLayer.jsx
src/map/MagnitudeLegend.jsx
src/charts/GutenbergRichterPlot.jsx
src/charts/CorrelationIntegralPlot.jsx
src/ui-app/LoadingSpinner.jsx
src/ui-app/ErrorBanner.jsx
```

### Replace (rewrite keeping same filename)
```
src/App.jsx                          ← wrap in ThemeProvider + SeismicStore, render AppShell
src/index.css                        ← full color token rewrite (keep Tailwind directives)
src/views/SpatialAnalysisView.jsx    ← new layout using new components + SeismicStore
src/views/PrecursorMonitorView.jsx   ← restyle only, keep all logic
src/views/FaultFractalView.jsx       ← restyle only, keep all logic
```

### Keep untouched
```
src/api.js
src/main.jsx
src/leafletIconFix.js
src/utils/*
src/data/validationPresets.js
src/components/AnomalyDetectionSummary.jsx
src/components/BValueTimeseriesChart.jsx
src/components/CorrelationChart.jsx
src/components/D2TimeseriesChart.jsx
src/components/EarthquakeMap.jsx
src/components/MagnitudeChart.jsx
src/components/PrecursorMonitor.jsx
src/components/ValidationMode.jsx
```

> Note: The existing components in `src/components/` are used by the Precursor Monitor and Fault Fractal tabs (restyle-only). The Spatial Analysis tab uses the new components in `src/map/` and `src/charts/` instead.

---

## Dependencies

Already installed (do not re-add): `react`, `react-dom`, `axios`, `leaflet`, `react-leaflet`, `plotly.js`, `react-plotly.js`, `tailwindcss`.

No new dependencies needed. Do not add PapaParse — CSV parsing is handled by the backend `/api/upload` endpoint.

---

## Key constraints

1. **No backend changes.** All API calls go through the existing `src/api.js` functions.
2. **No TypeScript** in any new file. All new files are `.jsx` or `.js`.
3. **No new npm packages** beyond what is already installed.
4. **Plotly charts must have explicit pixel heights** — do not use `h-full` or `flex-1` as the sole height constraint on a Plotly container. Use `style={{ height: '320px' }}` or similar.
5. **Leaflet icon fix** — `src/leafletIconFix.js` must remain imported in `src/main.jsx`.
6. **RISEQ date conversion** — already handled inside `fetchCatalogRiseq()` in `api.js`. Pass ISO dates from the UI; do not convert in components.
7. **min_events for sparse catalogs** — when running timeseries on validation presets, use `min_events: 5`. The default `30` will produce empty results for regional catalogs.
8. **Vite proxy** — in dev, `/api/*` is proxied to `http://localhost:8000` with no path rewrite (already configured in `vite.config.js`). In production, the backend serves the built frontend and handles `/api/*` directly. No changes needed.

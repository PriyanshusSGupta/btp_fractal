

# Fractal Seismicity Analyzer — v1 Plan (Spatial Analysis)

A refined, minimal Japanese-style web app for fetching earthquake catalogs and computing seismic fractal metrics (b-value, Mc, D₂) over a user-defined spatial region.

## Stack note

The current project is a TypeScript + Vite + Tailwind setup (it uses `shadcn/ui`, Vitest, ESLint with `.ts/.tsx` rules, and TS path aliases). Replacing the toolchain with plain JS would mean removing `shadcn/ui`, rewriting config files, and discarding the existing scaffold. **Recommendation**: keep the existing Vite + React + Tailwind project but author all new app files as plain `.jsx` (no TypeScript types in our code). The pre-existing `.tsx` UI primitives stay untouched and are imported normally — Vite handles both. If you want a hard "no `.ts/.tsx` anywhere" stance, say so and I'll strip shadcn and rewrite configs instead.

## Scope (v1)

Spatial Analysis tab only. Precursor Monitor, Validation presets, and time-series features are deferred.

## Layout (Japanese minimal)

```text
┌──────────────────────────────────────────────────────────────────┐
│  FRACTAL SEISMICITY ANALYZER          [USGS] [NCS]   ◐ theme    │
│  ─────────────────────────────────────────────────────────────── │
├────────────────────────────┬─────────────────────────────────────┤
│ 01. DATA SOURCE            │                                     │
│   ○ USGS  ● NCS India      │                                     │
│                            │                                     │
│ 02. REGION                 │           LEAFLET MAP               │
│   Himalaya  Peninsular     │     (markers + draggable circle)    │
│   Andaman   Kutch          │                                     │
│   ── min/max lat/lon ──    │                                     │
│                            │                                     │
│ 03. TIME WINDOW            ├─────────────────────────────────────┤
│   start ─ end   Mmin 2.5   │  03. GUTENBERG–RICHTER              │
│   [ FETCH ]   [ UPLOAD ]   │     log10 N vs M    b = 0.92        │
│   1,496 events · 2.6–7.1   │                                     │
│                            ├─────────────────────────────────────┤
│ 04. SPATIAL ANALYSIS       │  04. CORRELATION INTEGRAL           │
│   ▣ enable circle  250 km  │     log C(r) vs log r   D₂ = 1.74   │
│   [ ANALYZE ]              │                                     │
│                            │                                     │
│ 05. RESULTS                │                                     │
│   b      0.92              │                                     │
│   Mc     3.1               │                                     │
│   D₂     1.74              │                                     │
│   N≥Mc   842               │                                     │
│   ── HIGH HAZARD ──        │                                     │
└────────────────────────────┴─────────────────────────────────────┘
```

- White/light bg (`#FFFFFF` light, `#E9E9E9` muted surfaces), black/dark-gray text.
- Inter, bold uppercase numeric section labels (`01. DATA SOURCE`), 11px tracking-wide.
- Thin 1px hairline dividers, no shadows, no gradients, no rounded corners beyond 2px.
- Asymmetric grid: ~360px left rail, fluid right column.
- Dark mode: pure black bg, thin white hairlines, white text — toggled via existing `dark` class.

## Theming

- Drive every color via CSS variables in `src/index.css` (`--background`, `--foreground`, `--rule`, `--label`, `--accent-marker-low/mid/high`, etc.) under `:root` and `.dark`.
- Light: `--background: 0 0% 100%`, `--foreground: 0 0% 8%`, `--muted: 0 0% 91%` (#E9E9E9), `--rule: 0 0% 80%`.
- Dark: `--background: 0 0% 0%`, `--foreground: 0 0% 98%`, `--rule: 0 0% 25%`.
- Marker colors stay desaturated: low = light gray, mid = medium gray, high = black (light mode) / white (dark mode) — preserves the Japanese palette while keeping magnitude legible.
- `ThemeProvider` (jsx) stores `light|dark` in localStorage, toggles `document.documentElement.classList`. Tailwind already has `darkMode: ["class"]`.

## Components (all `.jsx`, in `src/`)

Layout / shell
- `theme/ThemeProvider.jsx`, `theme/ThemeToggle.jsx`
- `layout/AppShell.jsx` (header + 2-column grid)
- `layout/SectionLabel.jsx` (`01. DATA SOURCE` style)
- `layout/Hairline.jsx`

Sidebar — Controls
- `controls/DataSourceToggle.jsx` (USGS / NCS)
- `controls/RegionPresets.jsx` (4 presets, fills bbox)
- `controls/BoundingBoxInputs.jsx`
- `controls/DateRangePicker.jsx` (auto-formats ISO vs DD-MM-YYYY per source)
- `controls/MinMagnitudeInput.jsx`
- `controls/FetchButton.jsx` + `controls/CSVUploadButton.jsx`
- `controls/EventCountBadge.jsx`
- `controls/SpatialModeToggle.jsx` + `controls/CircleRadiusSlider.jsx`
- `controls/AnalyzeButton.jsx`

Sidebar — Results
- `results/MetricCard.jsx` (used for b, Mc, D₂, N≥Mc)
- `results/HazardZoneBadge.jsx` (text + hairline, no fill)
- `results/AdaptiveThresholdToggle.jsx`

Map
- `map/LeafletMap.jsx` (react-leaflet)
- `map/EarthquakeMarkerLayer.jsx`
- `map/EarthquakePopup.jsx`
- `map/MagnitudeLegend.jsx`
- `map/SpatialCircle.jsx` (draggable + resizable, leaflet-draw or custom handle)

Charts (Plotly via `react-plotly.js`)
- `charts/GutenbergRichterPlot.jsx`
- `charts/CorrelationIntegralPlot.jsx`
- Plotly layout overrides for monochrome theme (no gridlines except 1px hairlines, Inter font, transparent paper bg).

Feedback / utility
- `ui-app/LoadingSpinner.jsx` (thin rotating hairline)
- `ui-app/ErrorBanner.jsx`
- `ui-app/InsufficientDataWarning.jsx`
- `ui-app/ThresholdInfoTooltip.jsx`
- `ui-app/DownloadCSVButton.jsx`

State
- React Context `SeismicStore` (jsx) holding: source, bbox, dates, mmin, events, circle, results. Keeps things lightweight; no Redux.

## Data fetching

USGS FDSN (CORS-friendly): direct browser `fetch` to `https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=…&endtime=…&minmagnitude=…&minlatitude=…&maxlatitude=…&minlongitude=…&maxlongitude=…`.

NCS India RISEQ (no public CORS): proxy via Lovable Cloud edge function `ncs-fetch` that accepts `{startDate,endDate,minMag,bbox}` and forwards to the NCS endpoint, normalizing the response to the same `{lat,lon,depth,mag,time,place}` shape used by USGS.

CSV upload parsed client-side (PapaParse) into the same shape.

## Computations (edge function)

A single edge function `seismic-analyze` (Deno) accepts `{events, circle?}` and returns `{bValue, mc, d2, r2, eventsAboveMc, hazardZone, grCurve, ciCurve}`.

- **Mc**: maximum-curvature method (default) or μ−σ adaptive (toggle sent in payload).
- **b-value**: Aki–Utsu MLE, `b = log10(e) / (mean(M) − (Mc − ΔM/2))`.
- **D₂**: pairwise great-circle distances on events filtered by Mc and (optionally) the spatial circle, build correlation integral C(r), linear fit of log C vs log r in the scaling range, return slope (D₂) and R².
- Returns curve arrays so the frontend just plots; no math in the browser.
- Edge function uses Lovable Cloud, CORS via `corsHeaders`, input validated with Zod.

## Map interaction

- Click "enable circle" → next map click drops circle at that point with current radius. Drag center to move; drag edge handle to resize. Slider also resizes.
- `CircleEarthquakeHighlight` re-styles markers inside circle (filled black/white) vs outside (hollow ring).
- `ANALYZE` posts only the events inside the circle (or full set if circle disabled) to the edge function.

## CSV export

`DownloadCSVButton` exports current analyzed event set with columns: `time, lat, lon, depth, mag, inside_circle, used_in_fit`.

## Files added / changed

Added (new):
- `src/theme/*`, `src/layout/*`, `src/controls/*`, `src/results/*`, `src/map/*`, `src/charts/*`, `src/ui-app/*`, `src/state/SeismicStore.jsx`, `src/lib/usgs.js`, `src/lib/ncs.js`, `src/lib/csv.js`, `src/lib/api.js`
- `supabase/functions/seismic-analyze/index.ts`, `supabase/functions/ncs-fetch/index.ts`

Changed:
- `src/pages/Index.jsx` (replaces `.tsx`, mounts `AppShell`)
- `src/App.tsx` (route to new `Index.jsx`, wrap in `ThemeProvider` + `SeismicStore`)
- `src/index.css` (full color-token rewrite for monochrome light/dark)
- `tailwind.config.ts` (extend `fontFamily.sans` with Inter/Helvetica; add `letterSpacing.label`)
- `index.html` (Inter font preconnect)

Untouched: `src/components/ui/*` (shadcn primitives remain available but mostly unused in the minimal layout).

## Dependencies to add

`leaflet`, `react-leaflet`, `plotly.js-dist-min`, `react-plotly.js`, `papaparse`.

## Backend

Lovable Cloud must be enabled to deploy `seismic-analyze` and `ncs-fetch` edge functions. No database tables required for v1.

## Out of scope (v1, deferred)

Precursor Monitor tab, rolling-window time series, anomaly cards, validation presets (Gorkha/Bhuj/Kashmir), windows CSV export — all flagged for a v2 plan once Spatial Analysis is verified.


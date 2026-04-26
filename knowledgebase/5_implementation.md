# 5. Implementation

---

## 6. IMPLEMENTATION

### Full Tech Stack

#### Backend — Python (`backend/requirements.txt`)

| Library | Version | Purpose in this project |
|---|---|---|
| `fastapi` | 0.115.12 | Web framework; all API endpoints defined with `@app.get` / `@app.post` decorators |
| `uvicorn[standard]` | 0.34.0 | ASGI server; run command: `uvicorn backend.main:app --reload` |
| `httpx` | 0.28.1 | Async HTTP client for USGS FDSN API and RISEQ POST requests |
| `pydantic` | 2.11.3 | Request/response validation models (`EarthquakeEvent`, `AnalyzeRequest`, etc.) |
| `pandas` | 2.2.3 | CSV parsing in `POST /upload`; time column conversion |
| `python-multipart` | 0.0.20 | Enables `UploadFile` / `File(...)` in FastAPI for CSV and GeoJSON uploads |
| `json5` | 0.9.28 | Parses JS-style GeoJSON objects extracted from RISEQ HTML responses |
| `shapely` | 2.0.6 | Parses GeoJSON geometries (LineString, MultiLineString) for fault fractal analysis |
| `Pillow` | 11.2.1 | Rasterises fault trace segments onto a 1024×1024 binary grid for box-counting |
| `numpy` | 2.2.5 | `numpy.polyfit` for log-log regression in box-counting fractal dimension |

#### Frontend — JavaScript/React (`frontend/package.json`)

**Runtime dependencies**:
| Library | Version | Purpose in this project |
|---|---|---|
| `react` | ^19.2.5 | UI framework; all components are React functional components with hooks |
| `react-dom` | ^19.2.5 | DOM rendering; `createRoot` in `main.jsx` |
| `axios` | ^1.15.2 | HTTP client for all API calls; configured with `baseURL: '/api'` in `api.js` |
| `leaflet` | ^1.9.4 | Interactive map library; circle markers, popups, spatial circle overlay |
| `react-leaflet` | ^5.0.0 | React bindings for Leaflet; `MapContainer`, `TileLayer`, `CircleMarker`, `Circle`, `Polyline` |
| `plotly.js` | ^3.5.0 | Charting library; G-R plot, correlation integral, D₂ timeseries, b-value timeseries, box-counting log-log |
| `react-plotly.js` | ^2.6.0 | React wrapper for Plotly; used as `<Plot>` component in all chart components |

**Dev dependencies**:
| Library | Version | Purpose |
|---|---|---|
| `vite` | ^8.0.9 | Build tool and dev server; proxies `/api/*` to `http://localhost:8000` |
| `@vitejs/plugin-react` | ^6.0.1 | Vite plugin for React JSX transform |
| `tailwindcss` | ^4.2.4 | Utility-first CSS framework; all styling via Tailwind classes |
| `@tailwindcss/vite` | ^4.2.4 | Tailwind v4 Vite plugin |
| `eslint` | ^9.39.4 | Linter |
| `eslint-plugin-react-hooks` | ^7.1.1 | React hooks linting rules |
| `eslint-plugin-react-refresh` | ^0.5.2 | Fast refresh linting |
| `globals` | ^17.5.0 | ESLint globals config |
| `@types/react` | ^19.2.14 | TypeScript types for React (used by IDE tooling) |
| `@types/react-dom` | ^19.2.3 | TypeScript types for React DOM |

---

### Codebase Structure

#### Backend

| File | Description |
|---|---|
| `backend/__init__.py` | Empty package marker |
| `backend/main.py` | All FastAPI endpoints and all seismic math functions (962 lines). Contains: `get_catalog()`, `get_catalog_riseq()`, `_estimate_mc_maxc()`, `_aki_b_value()`, `_haversine_km()`, `_correlation_fractal_dimension()`, `classify_hazard()`, `_ols_slope_intercept()`, `_fit_d2_b_relationship()`, `analyze()`, `upload_csv()`, `_extract_segments()`, `_rasterise()`, `_rasterise_feature()`, `_pixel_length()`, `_compute_fractal()`, `_box_count()`, `fault_fractal()`, `timeseries()` |
| `backend/models.py` | All Pydantic request/response models: `EarthquakeEvent`, `EarthquakeInput`, `SpatialWindow`, `AnalyzeRequest`, `CorrelationIntegral`, `AnalyzeResponse`, `TimeseriesEventInput`, `TimeseriesRequest`, `MainshockEvent`, `TimeseriesPoint`, `TimeseriesResponse`, `FaultFractalResponse` |
| `backend/requirements.txt` | Pinned Python dependencies (10 packages) |

#### Frontend

| File | Description |
|---|---|
| `frontend/src/main.jsx` | React entry point; mounts `<App>` into `#root` with `StrictMode`; imports `leafletIconFix` |
| `frontend/src/App.jsx` | Root component; tab bar (Spatial Analysis, Precursor Monitor, Fault Fractal); shared catalog state (`events`, `loading`, `error`); routes `_source` flag to USGS or RISEQ API |
| `frontend/src/api.js` | All axios API calls: `fetchCatalog()`, `analyzeEvents()`, `fetchTimeseries()`, `fetchCatalogRiseq()`, `uploadCsv()`, `uploadFaultGeoJSON()` |
| `frontend/src/index.css` | Tailwind CSS directives + Leaflet CSS import |
| `frontend/src/leafletIconFix.js` | Fixes Leaflet default marker icon broken by Vite's asset hashing |
| `frontend/src/views/SpatialAnalysisView.jsx` | Full Spatial Analysis tab: sidebar + map + G-R chart + correlation chart; manages spatial circle state and history |
| `frontend/src/views/PrecursorMonitorView.jsx` | Full Precursor Monitor tab: timeseries controls + validation mode + D₂/b charts + anomaly summary; manages shared x-axis zoom state |
| `frontend/src/views/FaultFractalView.jsx` | Full Fault Fractal tab: GeoJSON upload + fault map + box-counting chart + data table; per-feature D colour scale |
| `frontend/src/components/Sidebar.jsx` | Left sidebar for Spatial Analysis: region selector (USGS + RISEQ), preset buttons, CSV upload, spatial mode toggle + radius slider, global analysis results, spatial window history table + CSV download |
| `frontend/src/components/EarthquakeMap.jsx` | Leaflet map: circle markers coloured by magnitude, spatial circle overlay, fly-to-bounds on data load, popup with magnitude/depth/time/coords |
| `frontend/src/components/MagnitudeChart.jsx` | Gutenberg-Richter plot (Plotly): log₁₀(cumulative count) vs magnitude, fitted G-R line, Mc vertical marker |
| `frontend/src/components/CorrelationChart.jsx` | Correlation integral plot (Plotly): log C(r) vs log r, fitted D₂ slope line, scaling regime boundary markers at 1 km and 500 km |
| `frontend/src/components/PrecursorMonitor.jsx` | Controls bar for timeseries: window_days, step_days, mainshock_magnitude, min_events inputs; "Run Time-Series Analysis" button |
| `frontend/src/components/D2TimeseriesChart.jsx` | D₂ over time (Plotly): teal line, rolling mean (white dashed), mean−1σ band (faint dotted), anomaly markers (hollow white squares), mainshock vertical lines, absolute threshold at D₂=1.4 |
| `frontend/src/components/BValueTimeseriesChart.jsx` | b-value over time (Plotly): orange line, rolling mean, mean−1σ band, anomaly markers, mainshock lines, absolute threshold at b=0.8 |
| `frontend/src/components/AnomalyDetectionSummary.jsx` | Per-mainshock anomaly cards: red alert card if D₂ or b anomaly detected in 90-day precursor window; grey card if no signal; click to zoom charts |
| `frontend/src/components/ValidationMode.jsx` | Collapsible validation mode panel: dropdown of 4 historical presets, region summary, literature reference box, "Load & Analyze" button |
| `frontend/src/data/validationPresets.js` | Static data: 4 historical earthquake presets with catalog params, timeseries params, and literature summaries |
| `frontend/src/utils/anomalyDetection.js` | Pure functions: `detectAnomalies()`, `getD2AnomalyDates()`, `getBValueAnomalyDates()` — adaptive threshold anomaly detection |
| `frontend/src/utils/exportCsv.js` | `downloadCsv()` — browser CSV download utility; `SPATIAL_CSV_COLUMNS` constant |
| `frontend/src/utils/haversine.js` | `haversineKm()` — great-circle distance; `eventsWithinRadius()` — spatial circle filter |
| `frontend/src/utils/mainshockOverlays.js` | `mainshockShapes()`, `mainshockAnnotations()`, `toMainshockDates()` — shared Plotly shapes/annotations for mainshock vertical lines |

#### Root-level scripts

| File | Description |
|---|---|
| `script.py` | Standalone scraper: POSTs to RISEQ, extracts embedded GeoJSON via brace-matching + json5, saves to `earthquakes.csv` |
| `bs_script.py` | Standalone scraper: POSTs to RISEQ, parses HTML table with BeautifulSoup, saves to `earthquakes.csv` |
| `earthquakes.csv` | Sample output from scraper scripts: 8 events, M≥5, India region, 2024-04-22 to 2024-07-31 |

---

### All API Endpoints

#### GET /catalog
- **Method**: GET
- **Path**: `/catalog`
- **Query parameters**: `minlat` (float, required), `maxlat` (float, required), `minlon` (float, required), `maxlon` (float, required), `starttime` (str, required, ISO 8601), `endtime` (str, required, ISO 8601), `minmagnitude` (float, default 0.0)
- **Return shape**: `List[EarthquakeEvent]` — `[{ id, latitude, longitude, depth, magnitude, time }, ...]`
- **External call**: `GET https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&...`

#### POST /catalog/riseq
- **Method**: POST
- **Path**: `/catalog/riseq`
- **Query parameters**: `start_time` (str, DD-MM-YYYY), `end_time` (str, DD-MM-YYYY), `region` (str, default "I"), `mag_min` (float, default 2.5), `mag_max` (float, default 10.0), `depth_min` (float, default 0.0), `depth_max` (float, default 1000.0)
- **Return shape**: `List[EarthquakeEvent]`
- **External call**: `POST https://riseq.seismo.gov.in/riseq/Earthquake/archive` with form payload

#### POST /analyze
- **Method**: POST
- **Path**: `/analyze`
- **Request body**: `AnalyzeRequest` — `{ events: [{ latitude, longitude, magnitude }], windows?: [{ name, events: [...] }] }`
- **Return shape**: `AnalyzeResponse` — `{ mc, b_value, event_count, d2, correlation_integral: { r_km, C_r }, hazard_classification, d2_b_relationship }`

#### POST /upload
- **Method**: POST
- **Path**: `/upload`
- **Request body**: `multipart/form-data` with field `file` (CSV file)
- **Required CSV columns**: `latitude`, `longitude`, `depth`, `magnitude`, `time`
- **Return shape**: `List[EarthquakeEvent]`

#### POST /timeseries
- **Method**: POST
- **Path**: `/timeseries`
- **Request body**: `TimeseriesRequest` — `{ events: [{ latitude, longitude, magnitude, time }], window_days: 90, step_days: 30, min_events: 30, mainshock_magnitude: 5.5 }`
- **Return shape**: `TimeseriesResponse` — `{ windows: [{ window_center_date, b_value, d2, n_events, d2_rolling_mean, d2_rolling_std, b_rolling_mean, b_rolling_std }], mainshocks: [{ time, magnitude, latitude, longitude }] }`

#### POST /fault-fractal
- **Method**: POST
- **Path**: `/fault-fractal`
- **Request body**: `multipart/form-data` with field `file` (.geojson or .json)
- **Return shape**: `FaultFractalResponse` — `{ fractal_dimension, r_squared, n_features, n_segments, grid_size, eps_values, n_values, log_inv_eps, log_n, fit_x, fit_y, features, per_feature }`

---

### Key Engineering Decisions

1. **All seismic math in the backend**: No statistical computation in the frontend. The frontend only renders results. This keeps the Python scientific stack (numpy, scipy-equivalent OLS) separate from the React UI.

2. **Pure Python OLS without scipy**: The OLS slope/intercept and D₂ fitting are implemented from scratch using basic arithmetic (`cov / var`), avoiding a scipy dependency.

3. **json5 for RISEQ parsing**: The RISEQ site embeds a JavaScript object (not valid JSON) in its HTML response. `json5` handles JS-style unquoted keys and trailing commas.

4. **Vite proxy for CORS**: `vite.config.js` proxies `/api/*` → `http://localhost:8000`, eliminating CORS configuration in development.

5. **Explicit Plotly optimizeDeps**: `vite.config.js` includes `optimizeDeps: { include: ['react-plotly.js', 'plotly.js'] }` to force esbuild pre-bundling of these CJS packages into ESM.

6. **Expanding-window (not fixed-window) rolling stats**: Rolling mean and std for anomaly detection use all windows up to the current one, not a fixed lookback. This means early windows have high variance (few data points) and later windows stabilise.

7. **Shared catalog state in App.jsx**: Both `SpatialAnalysisView` and `PrecursorMonitorView` read from the same `events` state in `App.jsx`. Loading data in the Spatial tab makes it immediately available in the Precursor Monitor tab.

8. **Explicit pixel heights for Plotly**: All Plotly charts use `style={{ height: '420px' }}` or `style={{ height: '400px' }}` rather than CSS flex/percentage heights, because Plotly requires a concrete pixel size to render.

9. **Binary search for C(r)**: The sorted distance array enables O(log N) binary search for each r threshold, making the C(r) computation efficient despite the O(N²) distance generation.

10. **Per-feature fractal with global transform**: In the Fault Fractal analysis, all features are rasterised using the same global coordinate transform so pixel lengths are comparable across features. Features shorter than 10 pixels are skipped.

---

### How to Run the Project

From `README.md`:

```bash
# Backend
uvicorn backend.main:app --reload

# Frontend (in a separate terminal)
cd frontend && npm run dev
```

Vite dev server proxies `/api/*` → `http://localhost:8000`.

Frontend scripts (from `frontend/package.json`):
```json
"scripts": {
    "dev":     "vite",
    "build":   "vite build",
    "lint":    "eslint .",
    "preview": "vite preview"
}
```

---

### External APIs Used

#### USGS FDSN Web Services
- **URL**: `https://earthquake.usgs.gov/fdsnws/event/1/query`
- **Method**: GET
- **Key parameters**: `format=geojson`, `minlatitude`, `maxlatitude`, `minlongitude`, `maxlongitude`, `starttime`, `endtime`, `minmagnitude`
- **Timeout**: 30 seconds

#### NCS India RISEQ Archive
- **URL**: `https://riseq.seismo.gov.in/riseq/Earthquake/archive`
- **Method**: POST (form data)
- **Key parameters**: `region`, `days=C`, `start_time` (DD-MM-YYYY), `end_time` (DD-MM-YYYY), `mag_type=All`, `magnitude-min`, `magnitude-max`, `depth-min`, `depth-max`, `timezone=2`, `submit=Apply`
- **Timeout**: 60 seconds

#### OpenStreetMap Tile Server (via Leaflet)
- **URL template**: `https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`
- **Used in**: `EarthquakeMap.jsx` and `FaultFractalView.jsx` (both `<TileLayer>` components)
- **Attribution**: `&copy; OpenStreetMap contributors`

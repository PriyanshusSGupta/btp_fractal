# 6. Results and Evaluation

---

## 7. RESULTS & EVALUATION

### All Computed Metric Values

NOT FOUND IN REPO — no output files, screenshots, logs, or hardcoded test values with computed metric results are present in the repository. The application computes all metrics at runtime from user-selected catalog parameters. No pre-computed results are stored.

The only numeric values in the codebase are:
- **Threshold constants** (not computed results): b < 0.8, D₂ > 1.4
- **Literature-referenced expected values** (from `validationPresets.js`, not computed by this system)

---

### The Himalayan Analysis Results

NOT FOUND IN REPO — no output files or screenshots of a Himalayan analysis run are present.

The Himalayan preset is defined in `frontend/src/components/Sidebar.jsx`:
```javascript
{
    label: 'Himalaya',
    params: { minlat: '26', maxlat: '37', minlon: '72', maxlon: '97', minmagnitude: '2.5' }
}
```
Date range: last 10 years from runtime date (computed dynamically).

**Expected values from literature** (from `validationPresets.js`, Nepal 2015 preset):
- b-value: ~0.6–0.7 in the 6–12 months before the Gorkha mainshock
- D₂: > 1.6 in the Himalayan seismic belt
- Hazard classification: High Hazard Zone (inferred from b < 0.8 AND D₂ > 1.4)
- Number of events: NOT FOUND IN REPO (depends on USGS query at runtime)
- Mc: NOT FOUND IN REPO

---

### Temporal Analysis Results

NOT FOUND IN REPO — no stored timeseries output files.

**Structural information from code**:
- Number of windows computed: depends on catalog density, `window_days=90`, `step_days=30`, `min_events` setting
- Mainshocks identified: events with magnitude ≥ `mainshock_magnitude` (default 5.5, preset override 5.0)
- Anomalies detected: windows where D₂ < (d2_rolling_mean − d2_rolling_std) OR b < (b_rolling_mean − b_rolling_std) in the 90-day precursor window before each mainshock

**Validation preset parameters** (from `validationPresets.js`):
| Event | Catalog window | Min events/window | Mainshock M≥ |
|---|---|---|---|
| Nepal 2015 M7.8 | 2010-04-25 to 2015-04-24 (5 years) | 5 | 5.0 |
| Bhuj 2001 M7.6 | 1996-01-26 to 2001-01-25 (5 years) | 5 | 5.0 |
| Kashmir 2005 M7.6 | 2000-10-08 to 2005-10-07 (5 years) | 5 | 5.0 |
| Turkey 2023 M7.8 | 2018-02-06 to 2023-02-05 (5 years) | 5 | 5.0 |

---

### Threshold Comparison Findings (Fixed vs Adaptive)

**Fixed threshold** (absolute, from code constants):
- D₂ threshold: 1.4 (orange dotted line in `D2TimeseriesChart.jsx`, `HAZARD_THRESHOLD = 1.4`)
- b threshold: 0.8 (yellow dotted line in `BValueTimeseriesChart.jsx`, `ABS_THRESHOLD = 0.8`)
- Used for: hazard classification (`classify_hazard()`), secondary reference lines on charts

**Adaptive threshold** (from `anomalyDetection.js`):
- D₂ threshold: `d2_rolling_mean − d2_rolling_std` (computed per-window, expanding window)
- b threshold: `b_rolling_mean − b_rolling_std` (computed per-window, expanding window)
- Used for: anomaly detection in the 90-day precursor window before each mainshock
- Anomaly markers: hollow white squares on the timeseries charts

**Design rationale** (from README and code comments):
- Fixed thresholds are global constants that do not account for regional baseline variability
- Adaptive thresholds detect anomalies relative to the local baseline, reducing false positives in regions with naturally low b-values or high D₂

**Quantitative comparison findings**: NOT FOUND IN REPO — no stored comparison results.

---

### Figures and Screenshots

NOT FOUND IN REPO — no image or screenshot files are present in the repository (other than UI assets).

**Image files present** (from `frontend/src/assets/`):
| File | Description |
|---|---|
| `frontend/src/assets/hero.png` | Hero/banner image (content unknown — binary file) |
| `frontend/src/assets/react.svg` | React logo SVG (Vite template default) |
| `frontend/src/assets/vite.svg` | Vite logo SVG (Vite template default) |
| `frontend/public/favicon.svg` | Browser tab favicon |
| `frontend/public/icons.svg` | Icon sprite (content unknown — binary file) |

No screenshots of analysis results, no output plots, no exported figures are stored in the repository.

---

## 8. CHALLENGES & LIMITATIONS

### Technical Challenges Visible in Code

#### 1. RISEQ HTML Parsing (backend/main.py)
The NCS India RISEQ API does not provide a clean REST endpoint. It returns an HTML page with an embedded JavaScript GeoJSON-like object. The extraction requires:
- Finding the `var json_` marker in HTML
- Brace-matching to extract the full JS object (handles nested braces)
- Parsing with `json5` (handles JS-style unquoted keys, trailing commas)

Error handling:
```python
if marker == -1:
    raise HTTPException(status_code=502,
        detail="RISEQ response did not contain expected GeoJSON data.")
```

#### 2. USGS 20,000 Event Limit (README.md)
"Queries returning more than 20,000 events may be silently truncated or error. Keep date ranges to 5 years or less for active regions."
No programmatic check for truncation is implemented in the code.

#### 3. D₂ Computation O(N²) Complexity (README.md + code)
"D2 computation is O(N²) — pairwise distances for N events. Fine up to ~500 events per window. Slow for very dense catalogs."
No optimisation (e.g., spatial indexing, approximate nearest neighbours) is implemented.

#### 4. Plotly Chart Height in Scroll Containers (README.md + code)
"Charts need an explicit pixel height (`style={{ height: '420px' }}`). Using `flex-1` or `h-full` inside a scroll container gives Plotly zero height to render against."
Workaround: all chart containers use explicit pixel heights (420px for timeseries charts, 400px for fault fractal chart, 300px for spatial analysis charts).

#### 5. Vite ESM/CJS Conflict (vite.config.js)
`react-plotly.js` and `plotly.js` are CJS packages that Vite's native ESM handling misresolves. Workaround:
```javascript
optimizeDeps: {
    include: ['react-plotly.js', 'plotly.js'],
}
```

#### 6. Leaflet Marker Icons Broken by Vite (leafletIconFix.js)
Vite's asset hashing breaks Leaflet's default marker icon URLs. Fixed in `frontend/src/leafletIconFix.js` (imported in `main.jsx`).

#### 7. Sparse Catalogs → Empty Timeseries (README.md)
"If the catalog has few events per 90-day window and `min_events` is too high, the timeseries returns empty."
Workaround: validation presets use `min_events: 5` instead of the default 30.

#### 8. ValueError Handling in Timeseries Windows (backend/main.py)
```python
try:
    mc = _estimate_mc_maxc(mags)
    b  = _aki_b_value(mags, mc)
    d2, _, _ = _correlation_fractal_dimension(inputs)
except ValueError:
    # Window doesn't have enough variance — skip silently
    win_start_ms += step_ms
    continue
```
Windows that fail (e.g., all events at the same magnitude, fewer than 3 events) are silently skipped.

#### 9. Per-Feature Fault Fractal Skipping (backend/main.py)
Features shorter than 10 pixels in the global coordinate transform are skipped:
```python
_MIN_PIXEL_LENGTH = 10.0
if total_px < _MIN_PIXEL_LENGTH:
    per_feature.append({..., "skipped": True,
        "skip_reason": f"too short ({total_px:.1f} px < {_MIN_PIXEL_LENGTH} px)"})
```

#### 10. Unused Import Warning (PrecursorMonitorView.jsx)
`detectAnomalies` is imported from `anomalyDetection.js` but never directly called in `PrecursorMonitorView.jsx` (it is called inside `AnomalyDetectionSummary.jsx`). ESLint reports this as a hint.

---

### Data Limitations from Code

1. **Minimum events for b-value**: 2 events above Mc (`_aki_b_value()` raises ValueError if `len(above) < 2`)
2. **Minimum events for D₂**: 3 events (`_correlation_fractal_dimension()` raises ValueError if `n < 3`)
3. **Minimum points in scaling regime for D₂ OLS**: 2 points in [1, 500] km range with C(r) > 0
4. **Minimum events per timeseries window**: configurable `min_events` (default 30, preset override 5)
5. **Mc filtering**: b-value uses only events ≥ Mc; `event_count` in response is the count above Mc, not total events
6. **No deduplication**: duplicate events from the USGS API are not removed
7. **No magnitude homogenisation**: ML, Mb, Mw are treated as equivalent; RISEQ returns multiple magnitude types in `magnitude_raw` (e.g., "5.1[ML] 5.0[Mb]") but the scraper extracts only the first numeric value

---

### Known Issues (from README.md)

1. USGS 20k event limit — silent truncation
2. Sparse catalogs → 0 windows if `min_events` too high
3. D₂ computation is O(N²) — slow for dense catalogs
4. Plotly chart height — requires explicit pixel size

---

### What the Adaptive Threshold Method Was Designed to Fix

From code logic and README context:

The fixed thresholds (b < 0.8, D₂ > 1.4) are global constants derived from general seismological literature. They work well for "average" tectonic settings but fail in two scenarios:
1. **Regions with naturally low b-values** (e.g., intraplate stable continental regions like Peninsular India): b is always below 0.8, so the fixed threshold always fires — no discriminating power.
2. **Regions with naturally high D₂** (e.g., distributed seismicity zones): D₂ is always above 1.4, so the fixed threshold always fires.

The adaptive threshold (`rolling_mean − rolling_std`) detects anomalies relative to the region's own baseline. A drop of more than 1 standard deviation below the local mean is flagged as anomalous, regardless of the absolute value. This makes the detector sensitive to *changes* in seismic pattern rather than absolute levels.

The 90-day precursor window (`PRECURSOR_DAYS = 90` in `anomalyDetection.js`) is consistent with the literature references in `validationPresets.js` (Panda et al. 2018: "anomalous b-value drop ~3 months before the event").

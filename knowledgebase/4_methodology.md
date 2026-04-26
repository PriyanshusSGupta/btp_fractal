# 4. Methodology

---

## 5. METHODOLOGY

### High-Level Approach

This is a **statistical seismology pipeline** combining:
- Classical frequency-magnitude analysis (Gutenberg-Richter / Aki MLE)
- Spatial fractal geometry (correlation integral / box-counting)
- Temporal sliding-window analysis with adaptive anomaly detection
- Rule-based hazard classification

It is not a machine learning approach. All estimators are closed-form or OLS-based. The novelty lies in the integration of multiple classical methods into a single interactive web platform with real-time data fetching and adaptive threshold anomaly detection.

---

### Full Step-by-Step Pipeline

#### Spatial Analysis Pipeline (POST /analyze)

```
User selects region + date range
    → GET /catalog (USGS FDSN API, GeoJSON)
    OR POST /catalog/riseq (NCS India, HTML-embedded GeoJSON)
    OR POST /upload (CSV)
    → EarthquakeEvent list (id, lat, lon, depth, magnitude, time)
    → User clicks "Analyse All" or places spatial circle on map
    → POST /analyze with [{ latitude, longitude, magnitude }]
        → _estimate_mc_maxc(magnitudes)          # MAXC method
        → _aki_b_value(magnitudes, mc)           # Aki MLE
        → _correlation_fractal_dimension(events) # correlation integral
        → classify_hazard(b, d2)                 # threshold rules
        → _fit_d2_b_relationship(windows)        # OLS across spatial windows (optional)
    → AnalyzeResponse { mc, b_value, event_count, d2, correlation_integral,
                        hazard_classification, d2_b_relationship }
    → MagnitudeChart (G-R plot) + CorrelationChart (log C(r) vs log r)
    → Sidebar: b-value hero, Mc/D₂/event_count stat cards, hazard badge
```

#### Temporal Analysis Pipeline (POST /timeseries)

```
Loaded events (with time field)
    → User sets window_days, step_days, min_events, mainshock_magnitude
    → POST /timeseries with [{ latitude, longitude, magnitude, time }]
        → Sort events by time
        → Extract mainshocks (magnitude >= mainshock_magnitude)
        → Slide window from t_start to t_end in step_ms increments:
            → Collect events in [win_start, win_end)
            → Skip if len(window_events) < min_events
            → _estimate_mc_maxc(mags)
            → _aki_b_value(mags, mc)
            → _correlation_fractal_dimension(inputs)
            → Compute expanding-window rolling mean and std for D₂ and b
            → Append TimeseriesPoint
    → TimeseriesResponse { windows: [...], mainshocks: [...] }
    → D2TimeseriesChart + BValueTimeseriesChart (Plotly, shared x-axis zoom)
    → AnomalyDetectionSummary (per-mainshock anomaly cards)
```

#### Fault Fractal Pipeline (POST /fault-fractal)

```
User uploads GeoJSON file
    → POST /fault-fractal
        → _extract_segments(geojson)             # walk FeatureCollection
        → _rasterise(segments, grid=1024)        # PIL binary image
        → _box_count(grid, eps) for eps in [2,4,8,16,32,64,128,256,512]
        → numpy.polyfit(log10(1/eps), log10(N), 1) → slope = D_f
        → Per-feature: _rasterise_feature() + _compute_fractal()
    → FaultFractalResponse { fractal_dimension, r_squared, per_feature, ... }
    → FaultMap (Leaflet, fault traces coloured by local D)
    → BoxCountChart (log-log plot, Plotly)
```

---

### b-value Computation: Exact Formula

**Method**: Aki (1965) Maximum Likelihood Estimator

**Implementation** (`_aki_b_value()` in `backend/main.py`):
```python
def _aki_b_value(magnitudes: List[float], mc: float) -> float:
    above = [m for m in magnitudes if m >= mc]
    if len(above) < 2:
        raise ValueError("Not enough events above Mc to estimate b-value (need at least 2).")
    mean_mag = sum(above) / len(above)
    denominator = mean_mag - mc
    if denominator <= 0:
        raise ValueError("Mean magnitude equals Mc; b-value is undefined.")
    return math.log10(math.e) / denominator
```

**Formula**:
```
b = log₁₀(e) / (mean_magnitude - Mc)
  = 0.4342944... / (mean_magnitude - Mc)
```

where `mean_magnitude` is the arithmetic mean of all events with magnitude ≥ Mc.

**Minimum events required**: 2 events above Mc.

---

### Fractal Dimension D₂: Exact Algorithm

**Method**: Correlation integral (Grassberger-Procaccia)

**Implementation** (`_correlation_fractal_dimension()` in `backend/main.py`):

**Step 1 — Pairwise haversine distances**:
```python
distances = []
for i in range(n):
    for j in range(i + 1, n):
        distances.append(
            _haversine_km(
                events[i].latitude, events[i].longitude,
                events[j].latitude, events[j].longitude,
            )
        )
distances.sort()
total_pairs = len(distances)  # N*(N-1)/2
```

**Step 2 — Correlation integral C(r)**:
```python
# 40 log-spaced r values from 0.1 to 1000 km
r_values = [10 ** (log_min + i * (log_max - log_min) / (n_r - 1)) for i in range(n_r)]
# n_r = 40, r_min = 0.1, r_max = 1000.0

for r in r_values:
    # Binary search: count distances < r
    lo, hi = 0, total_pairs
    while lo < hi:
        mid = (lo + hi) // 2
        if distances[mid] < r:
            lo = mid + 1
        else:
            hi = mid
    C_r_values.append(lo / total_pairs)
```

**Step 3 — OLS fit in scaling regime [1, 500] km**:
```python
# scaling_low = 1.0 km, scaling_high = 500.0 km
log_r_fit, log_C_fit = [], []
for r, C in zip(r_values, C_r_values):
    if scaling_low <= r <= scaling_high and C > 0:
        log_r_fit.append(math.log10(r))
        log_C_fit.append(math.log10(C))

# OLS slope: D2 = cov(log_r, log_C) / var(log_r)
n_fit = len(log_r_fit)
mean_r = sum(log_r_fit) / n_fit
mean_C = sum(log_C_fit) / n_fit
cov = sum((log_r_fit[i] - mean_r) * (log_C_fit[i] - mean_C) for i in range(n_fit))
var = sum((log_r_fit[i] - mean_r) ** 2 for i in range(n_fit))
d2 = cov / var
```

**Parameters**:
- `n_r = 40` (number of r values)
- `r_min = 0.1` km, `r_max = 1000.0` km (full range)
- `scaling_low = 1.0` km, `scaling_high = 500.0` km (OLS fitting range)
- Minimum events: 3 (raises ValueError if n < 3)
- Minimum points in scaling regime for OLS: 2

**Distance method**: Haversine great-circle distance, Earth radius = 6371.0 km (`_EARTH_RADIUS_KM = 6371.0`)

---

### Hazard Classification Logic: Exact if/else Thresholds

**Implementation** (`classify_hazard()` in `backend/main.py`):
```python
def classify_hazard(b_value: float, d2: float) -> str:
    high_b  = b_value < 0.8
    high_d2 = d2 > 1.4
    if high_b and high_d2:
        return "High Hazard Zone"
    if high_b or high_d2:
        return "Moderate Hazard Zone"
    return "Low Hazard Zone"
```

**Rules** (in priority order):
| Condition | Classification |
|---|---|
| b < 0.8 AND D₂ > 1.4 | High Hazard Zone |
| b < 0.8 OR D₂ > 1.4 (but not both) | Moderate Hazard Zone |
| neither | Low Hazard Zone |

**Thresholds**:
- b threshold: `0.8` (also used as `ABS_THRESHOLD = 0.8` in `BValueTimeseriesChart.jsx`)
- D₂ threshold: `1.4` (also used as `HAZARD_THRESHOLD = 1.4` in `D2TimeseriesChart.jsx`)

---

### Rolling Window Temporal Analysis: Exact Parameters and Logic

**Implementation** (`timeseries()` endpoint in `backend/main.py`):

**Default parameters** (from `TimeseriesRequest` Pydantic model in `backend/models.py`):
```python
window_days:         int = 90    # width of each sliding window in days
step_days:           int = 30    # step between window starts in days
min_events:          int = 30    # skip windows with fewer events
mainshock_magnitude: float = 5.5 # events at or above this are mainshocks
```

**Validation preset overrides** (from `validationPresets.js`):
```javascript
timeseries: { window_days: 90, step_days: 30, mainshock_magnitude: 5.0, min_events: 5 }
```
(All four presets use `min_events: 5` because regional catalogs are sparse)

**Default in PrecursorMonitor.jsx UI**:
```javascript
const DEFAULT_PARAMS = {
  window_days:         90,
  step_days:           30,
  mainshock_magnitude: 5.5,
  min_events:          10,   // UI default differs from backend default of 30
}
```

**Sliding window loop**:
```python
_MS_PER_DAY = 86_400_000
window_ms = body.window_days * _MS_PER_DAY
step_ms   = body.step_days   * _MS_PER_DAY

win_start_ms = t_start_ms
while win_start_ms + window_ms <= t_end_ms + step_ms:
    win_end_ms = win_start_ms + window_ms
    window_events = [e for e in valid if win_start_ms <= e.time < win_end_ms]
    if len(window_events) >= body.min_events:
        # compute mc, b, d2 ...
        center_ms = win_start_ms + window_ms // 2
    win_start_ms += step_ms
```

**Window centre date**: `win_start_ms + window_ms // 2`, formatted as `"%Y-%m-%d"` in UTC.

**Expanding-window rolling statistics** (computed inline):
```python
# D2 rolling stats
all_d2 = [w.d2 for w in windows] + [d2]
n_d2   = len(all_d2)
d2_mean = sum(all_d2) / n_d2
d2_std  = (sum((v - d2_mean)**2 for v in all_d2) / (n_d2 - 1))**0.5 if n_d2 >= 2 else 0.0

# b rolling stats
all_b  = [w.b_value for w in windows] + [b]
n_b    = len(all_b)
b_mean = sum(all_b) / n_b
b_std  = (sum((v - b_mean)**2 for v in all_b) / (n_b - 1))**0.5 if n_b >= 2 else 0.0
```

---

### Anomaly Detection: Fixed Threshold and Adaptive Threshold

**Implementation** (`frontend/src/utils/anomalyDetection.js`):

**Fixed threshold** (secondary reference lines on charts):
- D₂ absolute threshold: `HAZARD_THRESHOLD = 1.4` (orange dotted line in `D2TimeseriesChart.jsx`)
- b absolute threshold: `ABS_THRESHOLD = 0.8` (yellow dotted line in `BValueTimeseriesChart.jsx`)

**Adaptive threshold** (primary anomaly detection):
```javascript
const PRECURSOR_DAYS = 90
const MS_PER_DAY     = 86_400_000

// For each mainshock:
const precursorWindows = windows.filter((w) => {
    const wMs = new Date(w.window_center_date).getTime()
    return wMs >= (shockMs - PRECURSOR_DAYS * MS_PER_DAY) && wMs < shockMs
})

// Reference baseline: last precursor window's rolling stats
const last = precursorWindows[precursorWindows.length - 1]
const d2Threshold = (last.d2_rolling_mean ?? 0) - (last.d2_rolling_std ?? 0)
const bThreshold  = (last.b_rolling_mean  ?? 0) - (last.b_rolling_std  ?? 0)

// Anomaly flags
const d2Anomaly = minD2 < d2Threshold   // min D2 in precursor window < mean - 1σ
const bAnomaly  = minB  < bThreshold    // min b  in precursor window < mean - 1σ
const anomaly   = d2Anomaly || bAnomaly
```

**Adaptive threshold formula**:
```
D₂ anomaly: min(D₂ in 90-day precursor window) < d2_rolling_mean - d2_rolling_std
b anomaly:  min(b  in 90-day precursor window) < b_rolling_mean  - b_rolling_std
```

**Chart markers for anomalies** (`getD2AnomalyDates()`, `getBValueAnomalyDates()` in `anomalyDetection.js`):
```javascript
// D2 anomaly dates (for white square markers on chart)
windows.filter((w) =>
    w.d2 < w.d2_rolling_mean - w.d2_rolling_std
).map((w) => w.window_center_date)

// b anomaly dates
windows.filter((w) =>
    w.b_value < w.b_rolling_mean - w.b_rolling_std
).map((w) => w.window_center_date)
```

**What the adaptive threshold was designed to fix**: The fixed thresholds (b < 0.8, D₂ > 1.4) are global constants that do not account for regional baseline variability. A region with naturally low b-values (e.g., intraplate stable continental regions) would always trigger the fixed threshold. The adaptive threshold uses each region's own rolling mean and standard deviation, so anomalies are detected relative to the local baseline rather than a universal constant.

---

### D₂–b Relationship Fitting

**Implementation** (`_fit_d2_b_relationship()` in `backend/main.py`):

When ≥ 2 spatial windows are provided to `POST /analyze`, the system fits:
```
D₂ = X·b + Y
```
by OLS across the window-level b and D₂ estimates. Returns a formatted string like `"D2 = -0.8234*b + 2.1456"`.

```python
def _ols_slope_intercept(xs, ys):
    n = len(xs)
    mean_x = sum(xs) / n
    mean_y = sum(ys) / n
    cov = sum((xs[i] - mean_x) * (ys[i] - mean_y) for i in range(n))
    var = sum((xs[i] - mean_x) ** 2 for i in range(n))
    slope = cov / var
    intercept = mean_y - slope * mean_x
    return slope, intercept
```

---

### Novel Contributions vs. Standard Approaches

| Aspect | Standard Approach | This Project |
|---|---|---|
| b-value estimator | Aki MLE (standard) | Aki MLE — same |
| Mc estimation | MAXC, GFT, EMR | MAXC only |
| D₂ computation | Correlation integral (standard) | Correlation integral — same |
| Hazard classification | NOT FOUND IN REPO (no standard) | Combined b + D₂ threshold rules |
| Anomaly detection | Fixed thresholds | **Adaptive: rolling mean ± 1σ** (novel integration) |
| Data source | USGS only (most tools) | **USGS + NCS India RISEQ** (novel) |
| Fault fractal | Desktop tools (FracLac, etc.) | **Browser-based box-counting from GeoJSON** (novel) |
| Interface | Desktop software (ZMAP, MATLAB) | **Browser-based, real-time** (novel) |

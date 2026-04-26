# 1. Overview and Problem Statement

---

## 1. PROJECT OVERVIEW

### Full Project Title
**Earthquake Analysis Platform**
(Source: `README.md` heading; `frontend/package.json` name field: `"frontend"` — no separate project-level package.json exists at root)

### One-Line Summary
A full-stack seismological analysis tool that fetches earthquake catalogs, computes seismic statistics (b-value, fractal dimension D₂, magnitude of completeness), visualises them on an interactive map and time-series charts, and detects potential precursory signals before large earthquakes.

### Core Research Question / Hypothesis
Can the joint temporal evolution of the Gutenberg-Richter b-value and the correlation fractal dimension D₂ serve as a quantitative precursory signal for large earthquakes (M ≥ 5.5)?

Specifically:
- Does b-value drop below 0.8 (indicating elevated differential stress) in the 90-day window before a mainshock?
- Does D₂ deviate more than 1 standard deviation below its rolling mean (indicating spatial clustering of seismicity) before a mainshock?
- Can a combined hazard classification (High / Moderate / Low) derived from b and D₂ thresholds identify seismically stressed regions?

### Why This Problem Matters
- **Geophysical significance**: The Gutenberg-Richter b-value is inversely related to differential stress in the crust. Anomalously low b-values have been documented before several major earthquakes (Nepal 2015, Bhuj 2001, Kashmir 2005, Turkey 2023). Fractal dimension D₂ captures the spatial geometry of seismicity — clustering along a fault (low D₂) vs. distributed activity (high D₂).
- **Hazard mitigation**: India and surrounding regions (Himalaya, Andaman & Nicobar, Kutch) are among the world's most seismically active zones. Quantitative, reproducible tools for monitoring seismic precursors can inform disaster preparedness.
- **Gap in accessible tooling**: Most seismological analysis tools are desktop-only, require specialist software (ZMAP, MATLAB), or lack real-time data integration. This project provides a browser-based, API-driven platform accessible without specialist software installation.

### Expected Contribution and Outcome
- A reproducible, open pipeline from raw USGS/NCS catalog data to hazard classification.
- Validation against four well-documented historical earthquakes (Nepal 2015, Bhuj 2001, Kashmir 2005, Turkey-Syria 2023) with literature-referenced expected b-value and D₂ values.
- A third analysis mode (Fault Fractal) that computes box-counting fractal dimension of fault trace networks from GeoJSON uploads, extending the analysis from seismicity to fault geometry.

---

## 2. PROBLEM STATEMENT

### Precise Definition of the Problem

**Domain terms**: Given a catalog of earthquake events (latitude, longitude, magnitude, time, depth) for a geographic region and time window, compute:
1. The magnitude of completeness Mc (below which the catalog is incomplete).
2. The Gutenberg-Richter b-value (slope of the log-linear frequency-magnitude distribution).
3. The correlation fractal dimension D₂ (spatial clustering geometry of epicentres).
4. A hazard classification combining b and D₂.
5. Temporal evolution of b and D₂ via a sliding window, with anomaly detection relative to each metric's own rolling mean and standard deviation.

**Technical terms**: The system ingests GeoJSON from the USGS FDSN API (or HTML-embedded GeoJSON from the NCS India RISEQ archive, or user-uploaded CSV), normalises it to a common schema, and runs statistical estimators (MAXC, Aki MLE, correlation integral OLS) on the resulting event list.

### Inputs and Outputs

**Inputs**:
- Bounding box (minlat, maxlat, minlon, maxlon)
- Time range (starttime, endtime in ISO 8601)
- Minimum magnitude filter
- Optional: CSV file upload with columns `latitude, longitude, depth, magnitude, time`
- Optional: GeoJSON file with LineString/MultiLineString fault traces (for Fault Fractal tab)
- Sliding window parameters: `window_days` (default 90), `step_days` (default 30), `min_events` (default 30), `mainshock_magnitude` (default 5.5)

**Outputs**:
- `mc` (float): magnitude of completeness
- `b_value` (float): Gutenberg-Richter b-value
- `d2` (float): correlation fractal dimension
- `event_count` (int): number of events above Mc
- `hazard_classification` (string): "High Hazard Zone" | "Moderate Hazard Zone" | "Low Hazard Zone"
- `correlation_integral`: arrays of r_km and C_r for plotting
- `d2_b_relationship` (optional string): "D2 = X*b + Y" OLS fit across spatial windows
- Timeseries: list of `{window_center_date, b_value, d2, n_events, d2_rolling_mean, d2_rolling_std, b_rolling_mean, b_rolling_std}` per window
- Mainshocks: list of `{time, magnitude, latitude, longitude}` for events above threshold
- Fault fractal: `fractal_dimension`, `r_squared`, per-feature D values, box-counting data

### What Makes This Problem Non-Trivial

**Scientific challenges**:
- Magnitude of completeness is not fixed — it varies by region, network density, and time period. MAXC is a simple but imperfect estimator.
- The scaling regime for D₂ fitting ([1, 500] km) must be chosen carefully; outside this range the correlation integral is dominated by edge effects or discretisation noise.
- Sparse regional catalogs (e.g., Nepal M≥2.5 over 5 years) may have fewer than 30 events per 90-day window, requiring adaptive `min_events` settings.
- The D₂ computation is O(N²) in pairwise distances — computationally expensive for dense catalogs (>500 events per window).
- Distinguishing genuine precursory anomalies from statistical noise requires adaptive thresholds (rolling mean ± 1σ) rather than fixed cutoffs.

**Engineering challenges**:
- The USGS API silently truncates responses at 20,000 events.
- The NCS India RISEQ API returns HTML with an embedded JavaScript GeoJSON object (not a clean REST API), requiring brace-matching extraction and json5 parsing.
- Plotly charts require explicit pixel heights inside scroll containers — `flex-1` or `h-full` gives zero height.
- Vite's native ESM handling misresolves `react-plotly.js` and `plotly.js` CJS packages without explicit `optimizeDeps.include` configuration.

### Gaps in Existing Tools This Project Addresses
- **No browser-based integrated tool** exists that combines USGS catalog fetching, b-value, D₂, hazard classification, temporal anomaly detection, and fault fractal analysis in a single interface.
- **NCS India (RISEQ) integration**: Most tools only support USGS. This project adds a second data source for Indian regional catalogs.
- **Adaptive anomaly detection**: Fixed-threshold approaches (b < 0.8, D₂ > 1.4) are supplemented with rolling-mean-based adaptive thresholds that account for regional baseline variability.
- **Fault fractal analysis**: Box-counting fractal dimension of fault trace networks (from GeoJSON) is not available in standard seismological web tools.

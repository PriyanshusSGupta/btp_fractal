# 2. Background and Domain Concepts

---

## 3. BACKGROUND & DOMAIN CONCEPTS

### Key Geophysical Concepts

#### Gutenberg-Richter Law
The empirical relationship between earthquake frequency and magnitude:
```
log₁₀(N) = a - b·M
```
where N is the number of earthquakes with magnitude ≥ M, `a` is a regional activity constant, and `b` is the slope (b-value). In this codebase, the G-R plot is rendered in `MagnitudeChart.jsx` as log₁₀(cumulative count) vs. magnitude, with a fitted line using the computed b-value and Mc.

#### b-value
The slope of the Gutenberg-Richter frequency-magnitude distribution. Physically, b-value is inversely related to differential stress in the crust:
- **Low b (< 0.8)**: high differential stress, fewer small earthquakes relative to large ones — interpreted as a stressed, locked fault segment.
- **High b (> 1.2)**: low stress, swarm-like activity, volcanic regions.

In this project, b is computed using the **Aki (1965) Maximum Likelihood Estimator** (see Methodology). The threshold b < 0.8 is used as a hazard indicator (source: `classify_hazard()` in `backend/main.py`, `BValueTimeseriesChart.jsx` constant `ABS_THRESHOLD = 0.8`).

Literature values referenced in `validationPresets.js`:
- Nepal 2015: b ~0.6–0.7 in the 6–12 months before the Gorkha mainshock (Bhattacharya et al., 2017; Panda et al., 2018)
- Bhuj 2001: b ~0.5–0.65 throughout the 1990s (Kayal et al., 2002; Roy & Mondal, 2012)
- Kashmir 2005: b ~0.65 in the 12 months before the event (Mukhopadhyay et al., 2010)
- Turkey 2023: b dropping to ~0.7 along the East Anatolian Fault (Guvercin et al., 2022)

#### Magnitude of Completeness (Mc)
The minimum magnitude above which the seismic network detects essentially all earthquakes. Below Mc, the catalog is incomplete (small events are missed). In this project, Mc is estimated using the **MAXC method** (Maximum Curvature): the magnitude bin with the highest frequency in a 0.1-unit histogram. Implemented in `_estimate_mc_maxc()` in `backend/main.py`. Displayed as a vertical dotted yellow line on the Gutenberg-Richter plot.

#### Fractal Dimension D₂ (Correlation Dimension)
A measure of the spatial geometry of earthquake epicentre distributions. Computed via the **correlation integral** method (Grassberger & Procaccia, 1983 — inferred from algorithm structure):
```
C(r) = (number of pairs within distance r) / total_pairs
D₂ = slope of log C(r) vs log r  [in the scaling regime 1–500 km]
```
Interpretation:
- **D₂ ≈ 1**: seismicity clustered along a 1D structure (fault line)
- **D₂ ≈ 2**: seismicity distributed over a 2D area (planar zone)
- **D₂ > 1.4**: seismicity spread over a 2D area — used as a hazard threshold in this project (source: `classify_hazard()` in `backend/main.py`, `D2TimeseriesChart.jsx` constant `HAZARD_THRESHOLD = 1.4`)

Literature values referenced in `validationPresets.js`:
- Nepal 2015: D₂ > 1.6 in the Himalayan seismic belt before the Gorkha mainshock
- Bhuj 2001: D₂ near 1.3–1.5, indicating clustered seismicity
- Kashmir 2005: D₂ 1.4–1.7, with a transient drop below 1.4 before the event
- Turkey 2023: D₂ anomalies not widely published pre-event; retrospective studies suggest spatial clustering in the 6 months prior

#### Correlation Integral
The function C(r) = fraction of all event pairs separated by less than distance r. When plotted as log C(r) vs log r, the slope in the linear scaling regime gives D₂. Implemented in `_correlation_fractal_dimension()` in `backend/main.py`. Displayed in `CorrelationChart.jsx` with the scaling regime boundaries at 1 km and 500 km shown as dotted vertical lines.

#### Self-Organised Criticality (SOC)
The concept that the Earth's crust operates near a critical state, producing power-law distributions of earthquake sizes (the Gutenberg-Richter law) and fractal spatial distributions. Referenced implicitly through the use of b-value and D₂ as stress indicators — the system is designed to detect departures from the background critical state that may precede large ruptures. NOT explicitly named in code comments, but (inferred) from the theoretical framework underlying the hazard classification logic.

#### Omori Law
The empirical decay of aftershock rates following a mainshock: n(t) ∝ 1/(t + c)^p. NOT FOUND IN REPO — not implemented or referenced in any code file. The project focuses on precursory (pre-mainshock) signals rather than aftershock sequences.

#### Seismic Quiescence
A period of reduced seismicity before a large earthquake, sometimes interpreted as stress loading on a locked fault. Referenced indirectly in `validationPresets.js`: "Guvercin et al. (2022) identified seismic quiescence and anomalous b-value variations along the East Anatolian Fault."

### Key Computational / Statistical Methods

#### Aki (1965) Maximum Likelihood Estimator for b-value
```
b = log₁₀(e) / (mean_magnitude - Mc)
```
where `mean_magnitude` is computed over events with magnitude ≥ Mc. This is the standard MLE for the exponential distribution of magnitudes. Implemented in `_aki_b_value()` in `backend/main.py`.

#### MAXC (Maximum Curvature) for Mc
The magnitude bin with the peak frequency in a 0.1-unit histogram. Simple and fast, but can underestimate Mc in regions with heterogeneous network coverage. Implemented in `_estimate_mc_maxc()` in `backend/main.py`.

#### Correlation Integral (Grassberger-Procaccia)
Pairwise haversine distances → C(r) for 40 log-spaced r values from 0.1 to 1000 km → OLS slope of log C(r) vs log r in the [1, 500] km scaling regime. Implemented in `_correlation_fractal_dimension()` in `backend/main.py`.

#### Haversine Formula
Great-circle distance between two lat/lon points on a sphere of radius 6371 km. Used for both the D₂ pairwise distance computation (backend) and the spatial circle filter (frontend). Implemented independently in `backend/main.py` (`_haversine_km()`) and `frontend/src/utils/haversine.js` (`haversineKm()`).

#### Ordinary Least Squares (OLS)
Used in three places:
1. Fitting log C(r) vs log r to extract D₂ slope (backend `_correlation_fractal_dimension()`)
2. Fitting D₂ = X·b + Y across spatial windows (backend `_ols_slope_intercept()`, `_fit_d2_b_relationship()`)
3. Fitting log N vs log(1/ε) for box-counting fractal dimension (backend `_compute_fractal()`, using `numpy.polyfit`)

#### Expanding-Window Rolling Statistics
For each timeseries window, the rolling mean and standard deviation of D₂ and b-value are computed over all windows up to and including the current one (expanding window, not fixed-size rolling window). Implemented inline in the `/timeseries` endpoint in `backend/main.py`. Used for adaptive anomaly detection.

#### Box-Counting Fractal Dimension (Fault Fractal tab)
Fault traces from GeoJSON are rasterised onto a 1024×1024 binary grid using PIL. For each box size ε in [2, 4, 8, 16, 32, 64, 128, 256, 512] pixels, N(ε) = number of non-empty boxes is counted. D_f = slope of log₁₀(N) vs log₁₀(1/ε) fitted by `numpy.polyfit`. Implemented in `_compute_fractal()`, `_rasterise()`, `_box_count()` in `backend/main.py`.

### Prior Works Referenced in Code

All references appear in `frontend/src/data/validationPresets.js` as literature strings:

| Reference | Context |
|---|---|
| Bhattacharya et al. (2017) | b-value and D₂ anomalies before 2015 Nepal Gorkha M7.8 |
| Panda et al. (2018) | Anomalous b-value drop ~3 months before Nepal 2015 |
| Kayal et al. (2002) | Low b-value in Kutch rift zone before Bhuj 2001 |
| Roy & Mondal (2012) | b-value and D₂ for Bhuj 2001 |
| Mukhopadhyay et al. (2010) | b-values in NW Himalaya before Kashmir 2005 |
| Guvercin et al. (2022) | Seismic quiescence and b-value variations before Turkey 2023 |
| AFAD (2023) | Post-event analysis of Turkey-Syria 2023 |
| Melgar et al. (2023) | Post-event analysis of Turkey-Syria 2023 |

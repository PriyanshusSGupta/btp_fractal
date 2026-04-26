# 7. Conclusions and Future Work

---

## 9. CONCLUSIONS

### What the Application Demonstrably Does (Based on Code)

1. **Fetches real-time earthquake catalogs** from two independent sources:
   - USGS FDSN API (global coverage, GeoJSON)
   - NCS India RISEQ archive (India-specific, HTML-scraped GeoJSON)
   - User-uploaded CSV files

2. **Computes three seismic statistics** from any loaded catalog:
   - Magnitude of completeness Mc via MAXC (0.1-bin histogram peak)
   - Gutenberg-Richter b-value via Aki (1965) MLE
   - Correlation fractal dimension D₂ via pairwise haversine distances + OLS on log C(r) vs log r in [1, 500] km

3. **Classifies seismic hazard** using a combined b + D₂ rule:
   - High Hazard Zone: b < 0.8 AND D₂ > 1.4
   - Moderate Hazard Zone: b < 0.8 OR D₂ > 1.4
   - Low Hazard Zone: neither

4. **Performs spatial sub-region analysis**: Users can click anywhere on the map to place a circle (50–500 km radius) and instantly compute b, D₂, and hazard for events within that circle. A history table records all spatial analyses and can be exported as CSV.

5. **Fits a D₂–b linear relationship** across multiple spatial windows: `D₂ = X·b + Y` by OLS, when ≥ 2 spatial windows are provided.

6. **Runs temporal sliding-window analysis**: Slides a configurable window (default 90 days, step 30 days) across the catalog, computing b and D₂ per window, with expanding-window rolling mean and standard deviation.

7. **Detects precursory anomalies** using adaptive thresholds: flags windows where D₂ or b drops more than 1σ below the rolling mean in the 90-day period before each identified mainshock.

8. **Validates against four historical earthquakes**: Nepal 2015 M7.8, Bhuj 2001 M7.6, Kashmir 2005 M7.6, Turkey-Syria 2023 M7.8 — with pre-filled catalog parameters and literature-referenced expected values.

9. **Computes box-counting fractal dimension of fault networks**: Accepts GeoJSON files with LineString/MultiLineString fault traces, rasterises them onto a 1024×1024 grid, and computes D_f via box-counting (ε ∈ [2, 512] pixels) with per-feature local D values.

10. **Visualises all results** in an interactive browser-based interface:
    - Leaflet map with magnitude-coloured circle markers
    - Gutenberg-Richter plot (Plotly)
    - Correlation integral log-log plot (Plotly)
    - D₂ and b-value timeseries charts with mainshock markers and anomaly overlays (Plotly)
    - Fault trace map with D-coloured polylines (Leaflet)
    - Box-counting log-log chart (Plotly)

### Key Scientific Findings Visible in Results

NOT FOUND IN REPO — no stored computed results. The system is designed to reproduce findings consistent with:
- Bhattacharya et al. (2017): b ~0.6–0.7, D₂ > 1.6 before Nepal 2015
- Kayal et al. (2002): b ~0.5–0.65 in Kutch before Bhuj 2001
- Mukhopadhyay et al. (2010): b ~0.65, D₂ 1.4–1.7 before Kashmir 2005
- Guvercin et al. (2022): b ~0.7 along East Anatolian Fault before Turkey 2023

### Practical Applicability

- **Accessible**: Browser-based, no specialist software required
- **Real-time**: Fetches live USGS data; can be run on any region at any time
- **Reproducible**: All parameters are user-configurable and displayed in the UI
- **Exportable**: Spatial analysis history can be downloaded as CSV
- **Extensible**: Modular FastAPI backend and React component architecture

---

## 10. FUTURE WORK

### TODO Comments in Code

NOT FOUND IN REPO — no `TODO` comments are present in any code file.

### Features Mentioned in README as Planned

NOT FOUND IN REPO — the README does not list planned features. It is described as "a personal reference document" recording what has been built.

### Logical Next Steps Based on Current Implementation Gaps

The following are (inferred) from gaps visible in the current implementation:

1. **Additional Mc estimation methods**: Only MAXC is implemented. The Goodness-of-Fit (GFT) and Entire Magnitude Range (EMR) methods would improve Mc accuracy, especially for heterogeneous networks. The `_estimate_mc_maxc()` function is isolated and could be extended.

2. **Magnitude homogenisation**: The system treats ML, Mb, and Mw as equivalent. A conversion table (e.g., Mw = 0.67·ML + 1.0 for Indian catalogs) would improve b-value accuracy for mixed-type catalogs like RISEQ.

3. **Deduplication**: No duplicate event removal is implemented. Events appearing in both USGS and RISEQ catalogs for the same region would inflate event counts and bias statistics.

4. **Omori law / aftershock analysis**: The system identifies mainshocks but does not model aftershock decay. Adding Omori law fitting would complement the precursor analysis with post-mainshock characterisation.

5. **Declustering**: The catalog is not declustered (foreshocks and aftershocks are included). Standard declustering algorithms (Gardner-Knopoff, Reasenberg) would isolate background seismicity for more accurate b-value estimation.

6. **Optimised D₂ computation**: The current O(N²) pairwise distance computation limits window sizes to ~500 events. A spatial index (e.g., k-d tree, ball tree) could reduce this to O(N log N).

7. **Export of timeseries results**: The spatial analysis history can be exported as CSV, but timeseries window data (b, D₂, rolling stats per window) cannot. Adding a download button to the Precursor Monitor tab would complete the export functionality.

8. **Confidence intervals for b-value**: The Aki MLE has a known standard error: `σ_b = b / √N`. Displaying error bars on the b-value timeseries chart would communicate uncertainty.

9. **Multi-region comparison**: The current interface analyses one region at a time. A comparison view showing b and D₂ for multiple regions side-by-side would support regional hazard assessment.

10. **RISEQ bounding box filter**: The RISEQ endpoint does not support geographic bounding box filtering (only region codes). Adding a post-fetch lat/lon filter would allow sub-region analysis within RISEQ data.

11. **Production deployment**: The README only describes local development (`uvicorn --reload`, `npm run dev`). A production deployment configuration (Docker, environment variables, CORS settings for non-Vite environments) is absent.

12. **Automated testing**: No test files are present in the repository. Unit tests for `_aki_b_value()`, `_estimate_mc_maxc()`, `_correlation_fractal_dimension()`, and `classify_hazard()` would validate the seismic math against known inputs.

# 3. Dataset

---

## 4. DATASET

### Dataset Name and Source

**Primary source: USGS FDSN Earthquake Catalog**
- URL: `https://earthquake.usgs.gov/fdsnws/event/1/query`
- Accessed via HTTP GET from `backend/main.py`, constant `USGS_URL`

**Secondary source: NCS India RISEQ Archive**
- URL: `https://riseq.seismo.gov.in/riseq/Earthquake/archive`
- Accessed via HTTP POST from `backend/main.py`, constant `RISEQ_URL`

**Tertiary source: User-uploaded CSV**
- Accepted via `POST /upload` endpoint
- Required columns: `latitude`, `longitude`, `depth`, `magnitude`, `time`

---

### Exact API Call — USGS

**Endpoint**: `GET https://earthquake.usgs.gov/fdsnws/event/1/query`

**Parameters** (from `backend/main.py`, `get_catalog()` function):
```python
params = {
    "format":       "geojson",
    "minlatitude":  minlat,
    "maxlatitude":  maxlat,
    "minlongitude": minlon,
    "maxlongitude": maxlon,
    "starttime":    starttime,   # ISO 8601, e.g. "2010-04-25"
    "endtime":      endtime,     # ISO 8601, e.g. "2015-04-24"
    "minmagnitude": minmagnitude,
}
```

**HTTP client**: `httpx.AsyncClient(timeout=30.0)`

**Example preset call** (Nepal 2015 validation preset from `validationPresets.js`):
```
GET https://earthquake.usgs.gov/fdsnws/event/1/query
  ?format=geojson
  &minlatitude=26&maxlatitude=30
  &minlongitude=80&maxlongitude=88
  &starttime=2010-04-25&endtime=2015-04-24
  &minmagnitude=2.5
```

---

### Exact API Call — NCS India RISEQ

**Endpoint**: `POST https://riseq.seismo.gov.in/riseq/Earthquake/archive`

**Form payload** (from `backend/main.py`, `get_catalog_riseq()` function):
```python
payload = {
    "region":        region,       # e.g. "I", "H", "AN", "NE", "PI", "IG"
    "days":          "C",          # C = custom date range
    "start_time":    start_time,   # DD-MM-YYYY format, e.g. "01-04-2015"
    "end_time":      end_time,     # DD-MM-YYYY format
    "mag_type":      "All",
    "magnitude-min": str(mag_min),
    "magnitude-max": str(mag_max),
    "depth-min":     str(int(depth_min)),
    "depth-max":     str(int(depth_max)),
    "timezone":      "2",
    "submit":        "Apply",
}
headers = {"User-Agent": "Mozilla/5.0"}
```

**HTTP client**: `httpx.AsyncClient(timeout=60.0)` (longer timeout than USGS)

**RISEQ region codes** (from `backend/main.py`):
| Code | Region |
|---|---|
| `I` | India (all) |
| `AN` | Andaman & Nicobar |
| `H` | Himalaya |
| `NE` | Northeast India |
| `PI` | Peninsular India |
| `IG` | Indo-Gangetic Plain |

**Response format**: HTML page containing an embedded JavaScript GeoJSON-like object. Extraction method:
1. Find `var json_` marker in HTML
2. Locate opening `{` brace
3. Brace-match to extract the full JS object string
4. Parse with `json5.loads()` (handles JS-style unquoted keys)

---

### Format of Returned Data

**USGS**: GeoJSON (`"format": "geojson"`)
- Top-level: `{ "features": [...] }`
- Each feature: `{ "id": str, "properties": { "mag": float, "time": int_ms }, "geometry": { "coordinates": [lon, lat, depth] } }`

**RISEQ**: HTML-embedded GeoJSON-like JS object
- Same FeatureCollection structure after json5 parsing
- Properties: `{ "date": "YYYY-MM-DD", "time": "HH:MM:SS", "depth": float, "magnitude": float }`
- Coordinates: `[lon, lat, depth]`

**CSV upload**: Pandas DataFrame with columns `latitude, longitude, depth, magnitude, time`

---

### Key Fields / Variables Used

From the `EarthquakeEvent` Pydantic model (`backend/models.py`):
| Field | Type | Source |
|---|---|---|
| `id` | str | USGS feature id; `riseq_{idx}` for RISEQ; `upload_{idx}` for CSV |
| `latitude` | float | `geometry.coordinates[1]` (USGS/RISEQ) |
| `longitude` | float | `geometry.coordinates[0]` (USGS/RISEQ) |
| `depth` | float | `geometry.coordinates[2]` in km |
| `magnitude` | Optional[float] | `properties.mag` (USGS) / `properties.magnitude` (RISEQ) |
| `time` | Optional[int] | Unix timestamp in milliseconds |

For analysis (`EarthquakeInput` model):
- `latitude`, `longitude`, `magnitude` (depth not used in seismic statistics)

For timeseries (`TimeseriesEventInput` model):
- `latitude`, `longitude`, `magnitude`, `time` (Unix ms)

---

### Preprocessing Steps

All implemented in `backend/main.py`:

1. **Null filtering**: Events with `magnitude = None` are dropped before analysis (`valid = [e for e in body.events if e.magnitude is not None]`)

2. **Magnitude of completeness filtering**: b-value is computed only over events with `magnitude >= Mc`. Event count (`event_count`) is the count above Mc.

3. **Magnitude binning**: Magnitudes are rounded down to the nearest 0.1 bin using `_round_to_bin()`:
   ```python
   round(math.floor(mag / 0.1) * 0.1, 10)
   ```

4. **Time sorting**: Events are sorted by `time` (Unix ms) before sliding window analysis.

5. **CSV column normalisation**: Column names are stripped and lowercased (`df.columns = df.columns.str.strip().str.lower()`). Rows with missing `latitude`, `longitude`, `depth`, or `magnitude` are dropped (`df.dropna(subset=[...])`).

6. **CSV time conversion**: If the `time` column is not integer dtype, it is converted via `pd.to_datetime(df["time"], utc=True).astype("int64") // 1_000_000`.

7. **RISEQ timestamp construction**: Date string `"YYYY-MM-DD"` + time string `"HH:MM:SS"` are parsed with `datetime.strptime(f"{date_str} {time_str}", "%Y-%m-%d %H:%M:%S")`, then converted to Unix ms.

8. **Frontend date conversion for RISEQ**: ISO dates (YYYY-MM-DD) from the UI are converted to DD-MM-YYYY before sending to the backend (`toRiseqDate()` in `frontend/src/api.js`).

No deduplication logic is implemented. NOT FOUND IN REPO.
No magnitude homogenisation (e.g., converting ML to Mw) is implemented. NOT FOUND IN REPO.

---

### Magnitude of Completeness Method

**Method**: MAXC (Maximum Curvature)
**Implementation** (`_estimate_mc_maxc()` in `backend/main.py`):
```python
def _estimate_mc_maxc(magnitudes):
    freq = {}
    for m in magnitudes:
        b = round(math.floor(m / 0.1) * 0.1, 10)
        freq[b] = freq.get(b, 0) + 1
    return max(freq, key=lambda k: freq[k])
```
Bin width: 0.1 magnitude units (`_BIN_WIDTH = 0.1`)

---

### Known Limitations

From `README.md` "Known issues / things to watch":

1. **USGS 20,000 event limit**: Queries returning more than 20,000 events may be silently truncated or error. Keep date ranges to 5 years or less for active regions.

2. **Sparse catalogs → 0 windows**: If the catalog has few events per 90-day window and `min_events` is too high, the timeseries returns empty. Lower `min_events` or reduce `window_days`.

3. **D₂ computation is O(N²)**: Pairwise distances for N events. Fine up to ~500 events per window. Slow for very dense catalogs.

4. **Plotly chart height**: Charts need an explicit pixel height. Using `flex-1` or `h-full` inside a scroll container gives Plotly zero height to render against.

5. **MAXC underestimation** (inferred): MAXC is known to underestimate Mc in heterogeneous networks. No correction (e.g., Goodness-of-Fit method) is applied.

---

### Sample Data File: earthquakes.csv

Located at repo root. Generated by `bs_script.py` (BeautifulSoup scraper) or `script.py` (json5 scraper) from the RISEQ archive.

**Size**: 874 bytes, 9 rows (8 data rows + 1 header)
**Date range**: 2024-04-22 to 2024-07-31 (from script payload)
**Magnitude filter**: M ≥ 5.0
**Region**: India (all), `region = "I"`

**Columns**:
```
datetime, lat, lon, depth_km, magnitude_raw, location, magnitude
```

**Sample rows**:
```
2024-07-18 23:44:37 IST, 36.71, 70.21, 174.0, "5.1[ML] 5.0[Mb]", "52km SW of Fayzabad, Afghanistan", 5.1
2024-06-26 06:54:29 IST, 9.7, 89.79, 22.0, "5.5[ML] 5.5[Mb]", "385km SW of Portblair, Andaman and Nicobar island, India", 5.5
```

**Note**: This CSV uses IST datetime strings and a `magnitude_raw` field with multiple magnitude types (ML, Mb). It is a development/test artifact from the scraper scripts, not the format expected by `POST /upload` (which requires Unix ms timestamps).

---

### Actual Values from Outputs

NOT FOUND IN REPO — no output files, screenshots, or logs with computed metric values are present in the repository. All metric values are computed at runtime from user-selected catalog parameters.

Validation preset expected values (from `validationPresets.js` literature strings):
| Event | Expected b | Expected D₂ | Notes |
|---|---|---|---|
| Nepal 2015 M7.8 | ~0.6–0.7 | > 1.6 | Bhattacharya et al. 2017 |
| Bhuj 2001 M7.6 | ~0.5–0.65 | ~1.3–1.5 | Kayal et al. 2002 |
| Kashmir 2005 M7.6 | ~0.65 | 1.4–1.7 | Mukhopadhyay et al. 2010 |
| Turkey 2023 M7.8 | ~0.7 | NOT FOUND IN REPO (pre-event) | Guvercin et al. 2022 |

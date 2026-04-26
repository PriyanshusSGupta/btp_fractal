from fastapi import FastAPI, APIRouter, Query, HTTPException, UploadFile, File
from fastapi.staticfiles import StaticFiles
from typing import List, Optional
from datetime import datetime, timezone, timedelta
import io
import math
import re
import httpx
import json5 as _json5
import pandas as pd
from .models import EarthquakeEvent, EarthquakeInput, AnalyzeRequest, AnalyzeResponse, CorrelationIntegral, SpatialWindow, TimeseriesEventInput, TimeseriesRequest, TimeseriesPoint, TimeseriesResponse, MainshockEvent, FaultFractalResponse

app = FastAPI(title="Earthquake Catalog API")
router = APIRouter(prefix="/api")

USGS_URL = "https://earthquake.usgs.gov/fdsnws/event/1/query"


@router.get("/catalog", response_model=List[EarthquakeEvent])
async def get_catalog(
    minlat: float = Query(..., description="Minimum latitude", ge=-90, le=90),
    maxlat: float = Query(..., description="Maximum latitude", ge=-90, le=90),
    minlon: float = Query(..., description="Minimum longitude", ge=-180, le=180),
    maxlon: float = Query(..., description="Maximum longitude", ge=-180, le=180),
    starttime: str = Query(..., description="Start time in ISO 8601 format, e.g. 2024-01-01"),
    endtime: str = Query(..., description="End time in ISO 8601 format, e.g. 2024-01-31"),
    minmagnitude: float = Query(0.0, description="Minimum magnitude", ge=0),
):
    """
    Fetch earthquake events from the USGS FDSN API for a given bounding box,
    time range, and minimum magnitude.
    """
    params = {
        "format": "geojson",
        "minlatitude": minlat,
        "maxlatitude": maxlat,
        "minlongitude": minlon,
        "maxlongitude": maxlon,
        "starttime": starttime,
        "endtime": endtime,
        "minmagnitude": minmagnitude,
    }

    async with httpx.AsyncClient(timeout=30.0) as client:
        try:
            response = await client.get(USGS_URL, params=params)
            response.raise_for_status()
        except httpx.HTTPStatusError as e:
            raise HTTPException(
                status_code=e.response.status_code,
                detail=f"USGS API error: {e.response.text}",
            )
        except httpx.RequestError as e:
            raise HTTPException(
                status_code=503,
                detail=f"Failed to reach USGS API: {str(e)}",
            )

    data = response.json()
    features = data.get("features", [])

    results: List[EarthquakeEvent] = []
    for feature in features:
        props = feature.get("properties", {})
        coords = feature.get("geometry", {}).get("coordinates", [])

        # coords are [longitude, latitude, depth]
        if len(coords) < 3:
            continue

        results.append(
            EarthquakeEvent(
                id=feature.get("id", ""),
                longitude=coords[0],
                latitude=coords[1],
                depth=coords[2],
                magnitude=props.get("mag"),
                time=props.get("time"),
            )
        )

    return results


RISEQ_URL = "https://riseq.seismo.gov.in/riseq/Earthquake/archive"

# RISEQ region codes
RISEQ_REGIONS = {
    "India":              "I",
    "Andaman & Nicobar":  "AN",
    "Himalaya":           "H",
    "Northeast India":    "NE",
    "Peninsular India":   "PI",
    "Indo-Gangetic Plain":"IG",
}


@router.post("/catalog/riseq", response_model=List[EarthquakeEvent])
async def get_catalog_riseq(
    start_time: str = Query(..., description="Start date DD-MM-YYYY, e.g. 01-01-2020"),
    end_time:   str = Query(..., description="End date DD-MM-YYYY, e.g. 31-12-2020"),
    region:     str = Query("I",   description="RISEQ region code, e.g. I, AN, H, NE, PI, IG"),
    mag_min:    float = Query(2.5, description="Minimum magnitude", ge=0),
    mag_max:    float = Query(10.0, description="Maximum magnitude", le=10),
    depth_min:  float = Query(0.0,  description="Minimum depth km", ge=0),
    depth_max:  float = Query(1000.0, description="Maximum depth km"),
):
    """
    Fetch earthquake events from the NCS India RISEQ archive.

    The RISEQ site returns an HTML page containing an embedded GeoJSON-like
    JavaScript object. We POST the form, extract the JS object with brace
    matching, parse it with json5 (handles JS-style unquoted keys), and
    normalise the result to the same EarthquakeEvent schema as /catalog.

    Date format for start_time / end_time: DD-MM-YYYY  (e.g. 01-04-2015)
    """
    payload = {
        "region":        region,
        "days":          "C",          # C = custom date range
        "start_time":    start_time,
        "end_time":      end_time,
        "mag_type":      "All",
        "magnitude-min": str(mag_min),
        "magnitude-max": str(mag_max),
        "depth-min":     str(int(depth_min)),
        "depth-max":     str(int(depth_max)),
        "timezone":      "2",
        "submit":        "Apply",
    }
    headers = {"User-Agent": "Mozilla/5.0"}

    async with httpx.AsyncClient(timeout=60.0) as client:
        try:
            response = await client.post(RISEQ_URL, data=payload, headers=headers)
            response.raise_for_status()
        except httpx.HTTPStatusError as e:
            raise HTTPException(
                status_code=e.response.status_code,
                detail=f"RISEQ API error: {e.response.status_code}",
            )
        except httpx.RequestError as e:
            raise HTTPException(status_code=503, detail=f"Failed to reach RISEQ: {str(e)}")

    html = response.text

    # Locate the embedded JS GeoJSON object
    marker = html.find("var json_")
    if marker == -1:
        raise HTTPException(
            status_code=502,
            detail="RISEQ response did not contain expected GeoJSON data. "
                   "The site may be down or the query returned no results.",
        )

    brace_start = html.find("{", marker)
    if brace_start == -1:
        raise HTTPException(status_code=502, detail="Could not locate GeoJSON object in RISEQ response.")

    # Brace-match to extract the full JS object
    depth = 0
    end = brace_start
    for i in range(brace_start, len(html)):
        if html[i] == "{":
            depth += 1
        elif html[i] == "}":
            depth -= 1
            if depth == 0:
                end = i + 1
                break

    json_str = html[brace_start:end]

    try:
        data = _json5.loads(json_str)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to parse RISEQ GeoJSON: {exc}")

    features = data.get("features", [])
    results: List[EarthquakeEvent] = []

    for idx, feature in enumerate(features):
        props  = feature.get("properties", {}) or {}
        coords = (feature.get("geometry") or {}).get("coordinates", [])

        if len(coords) < 2:
            continue

        lon = coords[0]
        lat = coords[1]
        dep = coords[2] if len(coords) > 2 else None

        # RISEQ stores depth in properties too; prefer coords[2] if present
        if dep is None:
            try:
                dep = float(props.get("depth", 0) or 0)
            except (TypeError, ValueError):
                dep = 0.0

        try:
            mag = float(props.get("magnitude") or props.get("mag") or 0)
        except (TypeError, ValueError):
            mag = None

        # Build a Unix ms timestamp from the date + time strings
        # RISEQ format: date = "YYYY-MM-DD", time = "HH:MM:SS" (UTC)
        ts_ms: Optional[int] = None
        date_str = str(props.get("date") or "").strip()
        time_str = str(props.get("time") or "00:00:00").strip()
        if date_str:
            try:
                dt = datetime.strptime(f"{date_str} {time_str}", "%Y-%m-%d %H:%M:%S")
                dt = dt.replace(tzinfo=timezone.utc)
                ts_ms = int(dt.timestamp() * 1000)
            except ValueError:
                pass

        results.append(
            EarthquakeEvent(
                id=f"riseq_{idx}",
                longitude=float(lon),
                latitude=float(lat),
                depth=float(dep),
                magnitude=mag,
                time=ts_ms,
            )
        )

    return results
_BIN_WIDTH = 0.1

# Earth radius in km — used for haversine distance
_EARTH_RADIUS_KM = 6371.0


def _round_to_bin(mag: float, bin_width: float = _BIN_WIDTH) -> float:
    """Round a magnitude down to the nearest bin edge."""
    return round(math.floor(mag / bin_width) * bin_width, 10)


def _estimate_mc_maxc(magnitudes: List[float]) -> float:
    """
    MAXC method: Mc is the magnitude bin with the highest frequency.
    Bins are 0.1 wide, following standard seismological practice.
    """
    freq: dict[float, int] = {}
    for m in magnitudes:
        b = _round_to_bin(m)
        freq[b] = freq.get(b, 0) + 1
    return max(freq, key=lambda k: freq[k])


def _aki_b_value(magnitudes: List[float], mc: float) -> float:
    """
    Aki (1965) maximum likelihood b-value estimator:
        b = log10(e) / (mean_mag - Mc)
    where mean_mag is computed over events with magnitude >= Mc.
    """
    above = [m for m in magnitudes if m >= mc]
    if len(above) < 2:
        raise ValueError("Not enough events above Mc to estimate b-value (need at least 2).")
    mean_mag = sum(above) / len(above)
    denominator = mean_mag - mc
    if denominator <= 0:
        raise ValueError("Mean magnitude equals Mc; b-value is undefined.")
    return math.log10(math.e) / denominator


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance between two points in kilometres."""
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return 2 * _EARTH_RADIUS_KM * math.asin(math.sqrt(a))


def _correlation_fractal_dimension(
    events: List[EarthquakeInput],
    n_r: int = 40,
    r_min: float = 0.1,
    r_max: float = 1000.0,
    scaling_low: float = 1.0,
    scaling_high: float = 500.0,
) -> tuple[float, List[float], List[float]]:
    """
    Estimate the correlation fractal dimension D2 via the correlation integral.

    1. Compute all N*(N-1)/2 pairwise haversine distances.
    2. For each r in a log-spaced grid, C(r) = (pairs within r) / total_pairs.
    3. Fit log(C(r)) ~ D2 * log(r) over the linear scaling regime
       [scaling_low, scaling_high] km using ordinary least squares.

    Returns (D2, r_values, C_r_values).
    """
    n = len(events)
    if n < 3:
        raise ValueError("Need at least 3 events to compute fractal dimension.")

    # --- pairwise distances ---
    distances: List[float] = []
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

    # --- correlation integral C(r) for each threshold ---
    # log-spaced thresholds
    log_min = math.log10(r_min)
    log_max = math.log10(r_max)
    r_values = [
        10 ** (log_min + i * (log_max - log_min) / (n_r - 1))
        for i in range(n_r)
    ]

    C_r_values: List[float] = []
    for r in r_values:
        # binary search: count distances < r
        lo, hi = 0, total_pairs
        while lo < hi:
            mid = (lo + hi) // 2
            if distances[mid] < r:
                lo = mid + 1
            else:
                hi = mid
        C_r_values.append(lo / total_pairs)

    # --- OLS fit in the scaling regime ---
    log_r_fit, log_C_fit = [], []
    for r, C in zip(r_values, C_r_values):
        if scaling_low <= r <= scaling_high and C > 0:
            log_r_fit.append(math.log10(r))
            log_C_fit.append(math.log10(C))

    if len(log_r_fit) < 2:
        raise ValueError(
            "Not enough points in the scaling regime to fit D2. "
            "Try a larger dataset or wider scaling range."
        )

    # slope via OLS: D2 = cov(log_r, log_C) / var(log_r)
    n_fit = len(log_r_fit)
    mean_r = sum(log_r_fit) / n_fit
    mean_C = sum(log_C_fit) / n_fit
    cov = sum((log_r_fit[i] - mean_r) * (log_C_fit[i] - mean_C) for i in range(n_fit))
    var = sum((log_r_fit[i] - mean_r) ** 2 for i in range(n_fit))

    if var == 0:
        raise ValueError("Zero variance in log(r) within scaling regime; cannot fit D2.")

    d2 = cov / var
    return d2, r_values, C_r_values


def classify_hazard(b_value: float, d2: float) -> str:
    """
    Classify seismic hazard from b-value and correlation fractal dimension D2.

    Rules (in priority order):
      High Hazard     — b < 0.8  AND  D2 > 1.4
      Moderate Hazard — b < 0.8  OR   D2 > 1.4  (but not both)
      Low Hazard      — neither condition met
    """
    high_b = b_value < 0.8
    high_d2 = d2 > 1.4
    if high_b and high_d2:
        return "High Hazard Zone"
    if high_b or high_d2:
        return "Moderate Hazard Zone"
    return "Low Hazard Zone"


def _ols_slope_intercept(xs: List[float], ys: List[float]) -> tuple[float, float]:
    """Return (slope, intercept) from a simple OLS fit of ys ~ xs."""
    n = len(xs)
    mean_x = sum(xs) / n
    mean_y = sum(ys) / n
    cov = sum((xs[i] - mean_x) * (ys[i] - mean_y) for i in range(n))
    var = sum((xs[i] - mean_x) ** 2 for i in range(n))
    if var == 0:
        raise ValueError("Zero variance in b-values across windows; cannot fit D2 = X*b + Y.")
    slope = cov / var
    intercept = mean_y - slope * mean_x
    return slope, intercept


def _fit_d2_b_relationship(windows: List[SpatialWindow]) -> Optional[str]:
    """
    For each spatial window compute b and D2, then fit D2 = X*b + Y by OLS.
    Returns the formatted string, or None if fewer than 2 windows are provided
    or any window fails to produce valid estimates.
    """
    if len(windows) < 2:
        return None

    b_vals: List[float] = []
    d2_vals: List[float] = []

    for window in windows:
        mags = [e.magnitude for e in window.events]
        try:
            mc = _estimate_mc_maxc(mags)
            b = _aki_b_value(mags, mc)
            d2, _, _ = _correlation_fractal_dimension(window.events)
        except ValueError:
            # skip windows that don't have enough data
            continue
        b_vals.append(b)
        d2_vals.append(d2)

    if len(b_vals) < 2:
        return None

    try:
        slope, intercept = _ols_slope_intercept(b_vals, d2_vals)
    except ValueError:
        return None

    sign = "+" if intercept >= 0 else "-"
    return f"D2 = {slope:.4f}*b {sign} {abs(intercept):.4f}"


@router.post("/analyze", response_model=AnalyzeResponse)
def analyze(body: AnalyzeRequest):
    """
    Estimate magnitude of completeness (Mc) via the MAXC method, compute the
    Gutenberg-Richter b-value using the Aki maximum likelihood estimator,
    compute the correlation fractal dimension D2 from event coordinates,
    classify seismic hazard, and optionally fit D2 = X*b + Y across spatial windows.

    Steps:
    1. Build a frequency histogram of magnitudes in 0.1-unit bins.
    2. Mc = bin with the peak frequency.
    3. Filter to events with magnitude >= Mc.
    4. b = log10(e) / (mean_magnitude - Mc)
    5. Compute all pairwise haversine distances.
    6. C(r) = fraction of pairs within distance r, for log-spaced r in [0.1, 1000] km.
    7. D2 = slope of log(C(r)) vs log(r) in the linear scaling regime [1, 500] km.
    8. Classify hazard from b and D2.
    9. If >= 2 spatial windows supplied, fit D2 = X*b + Y by OLS across windows.
    """
    if not body.events:
        raise HTTPException(status_code=422, detail="Event list must not be empty.")

    magnitudes = [e.magnitude for e in body.events]

    mc = _estimate_mc_maxc(magnitudes)

    try:
        b = _aki_b_value(magnitudes, mc)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    event_count = sum(1 for m in magnitudes if m >= mc)

    try:
        d2, r_values, C_r_values = _correlation_fractal_dimension(body.events)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    hazard = classify_hazard(b, d2)
    d2_b_rel = _fit_d2_b_relationship(body.windows) if body.windows else None

    return AnalyzeResponse(
        mc=round(mc, 2),
        b_value=round(b, 4),
        event_count=event_count,
        d2=round(d2, 4),
        correlation_integral=CorrelationIntegral(
            r_km=[round(r, 6) for r in r_values],
            C_r=[round(c, 8) for c in C_r_values],
        ),
        hazard_classification=hazard,
        d2_b_relationship=d2_b_rel,
    )


_REQUIRED_CSV_COLUMNS = {"latitude", "longitude", "depth", "magnitude", "time"}


@router.post("/upload", response_model=List[EarthquakeEvent])
async def upload_csv(file: UploadFile = File(...)):
    """
    Accept a CSV file upload with columns: latitude, longitude, depth, magnitude, time.
    Parse it with pandas and return the same JSON format as GET /catalog.

    - `time` is expected as a Unix timestamp in milliseconds (integer), matching
      the USGS format returned by /catalog. String timestamps are also accepted
      and will be converted to milliseconds automatically.
    - Rows with missing latitude, longitude, depth, or magnitude are dropped.
    - An auto-incrementing id is assigned to each row (upload_0, upload_1, ...).
    """
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only .csv files are accepted.")

    contents = await file.read()

    try:
        df = pd.read_csv(io.BytesIO(contents))
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Failed to parse CSV: {exc}")

    missing = _REQUIRED_CSV_COLUMNS - set(df.columns.str.strip().str.lower())
    if missing:
        raise HTTPException(
            status_code=422,
            detail=f"CSV is missing required columns: {sorted(missing)}",
        )

    # Normalise column names to lowercase
    df.columns = df.columns.str.strip().str.lower()

    # Drop rows where any core numeric field is absent
    df = df.dropna(subset=["latitude", "longitude", "depth", "magnitude"])

    # Convert time to integer milliseconds if it isn't already
    if not pd.api.types.is_integer_dtype(df["time"]):
        try:
            df["time"] = (
                pd.to_datetime(df["time"], utc=True).astype("int64") // 1_000_000
            )
        except Exception as exc:
            raise HTTPException(
                status_code=422,
                detail=f"Could not parse 'time' column as timestamps: {exc}",
            )

    results: List[EarthquakeEvent] = []
    for idx, row in enumerate(df.itertuples(index=False)):
        results.append(
            EarthquakeEvent(
                id=f"upload_{idx}",
                latitude=float(row.latitude),
                longitude=float(row.longitude),
                depth=float(row.depth),
                magnitude=float(row.magnitude) if pd.notna(row.magnitude) else None,
                time=int(row.time) if pd.notna(row.time) else None,
            )
        )

    return results


# ── Fault fractal dimension ────────────────────────────────────────────────

import json as _json
import numpy as _np
from PIL import Image as _Image, ImageDraw as _ImageDraw
from shapely.geometry import shape as _shape, LineString as _LineString, MultiLineString as _MultiLineString

_GRID_SIZE = 1024
_BOX_SIZES = [2, 4, 8, 16, 32, 64, 128, 256, 512]


def _extract_segments(geojson_dict: dict) -> list[tuple]:
    """
    Walk a GeoJSON FeatureCollection (or bare geometry) and return a flat list
    of (x0, y0, x1, y1) coordinate tuples from all LineString / MultiLineString
    geometries.  Coordinates are in whatever CRS the file uses (typically WGS-84).
    """
    segments = []

    def _from_geometry(geom_dict):
        try:
            geom = _shape(geom_dict)
        except Exception:
            return
        lines = []
        if isinstance(geom, _LineString):
            lines = [geom]
        elif isinstance(geom, _MultiLineString):
            lines = list(geom.geoms)
        for line in lines:
            coords = list(line.coords)
            for i in range(len(coords) - 1):
                segments.append((coords[i][0], coords[i][1],
                                  coords[i + 1][0], coords[i + 1][1]))

    fc_type = geojson_dict.get("type", "")
    if fc_type == "FeatureCollection":
        for feat in geojson_dict.get("features", []):
            geom = feat.get("geometry")
            if geom:
                _from_geometry(geom)
    elif fc_type in ("LineString", "MultiLineString"):
        _from_geometry(geojson_dict)
    elif fc_type == "Feature":
        geom = geojson_dict.get("geometry")
        if geom:
            _from_geometry(geom)
    elif fc_type == "GeometryCollection":
        for geom in geojson_dict.get("geometries", []):
            _from_geometry(geom)

    return segments


def _rasterise(segments: list[tuple], grid: int = _GRID_SIZE):
    """
    Normalise all segments to [0, grid) using the bounding box of ALL segments,
    draw them onto a binary PIL image, and return (grid_array, transform).

    transform = (x_min, y_max, scale) — reusable for per-feature rasterisation
    so that pixel lengths are consistent across the whole dataset.
    """
    if not segments:
        raise ValueError("No line segments found in the GeoJSON.")

    xs = [s[0] for s in segments] + [s[2] for s in segments]
    ys = [s[1] for s in segments] + [s[3] for s in segments]
    x_min, x_max = min(xs), max(xs)
    y_min, y_max = min(ys), max(ys)

    span = max(x_max - x_min, y_max - y_min)
    if span == 0:
        raise ValueError("All fault coordinates are identical — cannot rasterise.")

    scale = (grid - 1) / span
    transform = (x_min, y_max, scale)

    def _px(x, y):
        return (int((x - x_min) * scale), int((y_max - y) * scale))

    img  = _Image.new("1", (grid, grid), 0)
    draw = _ImageDraw.Draw(img)
    for x0, y0, x1, y1 in segments:
        draw.line([_px(x0, y0), _px(x1, y1)], fill=1, width=1)

    return _np.array(img, dtype=bool), transform


def _rasterise_feature(segments: list[tuple], transform: tuple, grid: int = _GRID_SIZE) -> _np.ndarray:
    """
    Rasterise a single feature's segments using the global coordinate transform
    so pixel lengths are comparable to the global grid.
    """
    x_min, y_max, scale = transform

    def _px(x, y):
        return (int((x - x_min) * scale), int((y_max - y) * scale))

    img  = _Image.new("1", (grid, grid), 0)
    draw = _ImageDraw.Draw(img)
    for x0, y0, x1, y1 in segments:
        draw.line([_px(x0, y0), _px(x1, y1)], fill=1, width=1)

    return _np.array(img, dtype=bool)


def _pixel_length(x0: float, y0: float, x1: float, y1: float, transform: tuple) -> float:
    """Euclidean length of a segment in pixel space."""
    x_min, y_max, scale = transform
    px0 = (x0 - x_min) * scale
    py0 = (y_max - y0) * scale
    px1 = (x1 - x_min) * scale
    py1 = (y_max - y1) * scale
    return math.hypot(px1 - px0, py1 - py0)


def _compute_fractal(grid: _np.ndarray):
    """
    Run box-counting on a binary grid and fit log N ~ D * log(1/eps).
    Returns (D, r_squared) or None if there are fewer than 3 valid eps values.
    """
    eps_values = _BOX_SIZES
    n_values   = [_box_count(grid, eps) for eps in eps_values]

    valid_eps = [e for e, n in zip(eps_values, n_values) if n > 0]
    valid_n   = [n for n in n_values if n > 0]

    if len(valid_eps) < 3:
        return None

    log_inv_eps = _np.array([math.log10(1.0 / e) for e in valid_eps])
    log_n       = _np.array([math.log10(n)        for n in valid_n])

    coeffs  = _np.polyfit(log_inv_eps, log_n, 1)
    slope   = float(coeffs[0])
    y_pred  = slope * log_inv_eps + float(coeffs[1])
    ss_res  = float(_np.sum((log_n - y_pred) ** 2))
    ss_tot  = float(_np.sum((log_n - log_n.mean()) ** 2))
    r2      = 1.0 - ss_res / ss_tot if ss_tot > 0 else 0.0

    return round(slope, 4), round(r2, 4)
    """Count non-empty boxes of `box_size` pixels covering `grid`."""
    h, w = grid.shape
    count = 0
    for r in range(0, h, box_size):
        for c in range(0, w, box_size):
            if grid[r:r + box_size, c:c + box_size].any():
                count += 1
    return count


@router.post("/fault-fractal", response_model=FaultFractalResponse)
async def fault_fractal(file: UploadFile = File(...)):
    """
    Compute the box-counting fractal dimension of fault traces from a GeoJSON upload.

    Algorithm:
    1. Parse the GeoJSON (FeatureCollection, Feature, LineString, MultiLineString,
       or GeometryCollection).
    2. Extract all LineString / MultiLineString segments.
    3. Normalise coordinates and rasterise onto a 1024×1024 binary grid using PIL.
    4. For each box size eps in [2, 4, 8, 16, 32, 64, 128, 256, 512] pixels,
       count N(eps) = number of non-empty boxes.
    5. Fit log10(N) ~ D * log10(1/eps) using numpy.polyfit — slope = D_f.
    6. Return D_f, R², eps values, N values, log-log arrays, fitted line,
       and the original GeoJSON features for map display.

    Accepts: .geojson or .json files.
    """
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file provided.")
    if not file.filename.lower().endswith((".geojson", ".json")):
        raise HTTPException(status_code=400, detail="Only .geojson or .json files are accepted.")

    contents = await file.read()
    try:
        geojson = _json.loads(contents)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Invalid JSON: {exc}")

    # Extract original features for map display
    if geojson.get("type") == "FeatureCollection":
        features = geojson.get("features", [])
    elif geojson.get("type") == "Feature":
        features = [geojson]
    else:
        # Bare geometry — wrap in a feature so the frontend can display it
        features = [{"type": "Feature", "geometry": geojson, "properties": {}}]

    n_features = len(features)

    try:
        segments = _extract_segments(geojson)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    if not segments:
        raise HTTPException(
            status_code=422,
            detail="No LineString or MultiLineString geometries found in the file.",
        )

    try:
        global_grid, transform = _rasterise(segments, _GRID_SIZE)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))

    # ── Global box-counting ──────────────────────────────────────────────────
    eps_values = _BOX_SIZES
    n_values   = [_box_count(global_grid, eps) for eps in eps_values]

    valid_eps = [eps for eps, n in zip(eps_values, n_values) if n > 0]
    valid_n   = [n   for n   in n_values                     if n > 0]

    if len(valid_eps) < 3:
        raise HTTPException(
            status_code=422,
            detail="Too few non-empty boxes to fit a fractal dimension. "
                   "The fault geometry may be too sparse for the grid resolution.",
        )

    log_inv_eps_fit = _np.array([math.log10(1.0 / e) for e in valid_eps])
    log_n_fit       = _np.array([math.log10(n)        for n in valid_n])

    coeffs    = _np.polyfit(log_inv_eps_fit, log_n_fit, 1)
    slope     = float(coeffs[0])
    intercept = float(coeffs[1])

    y_pred  = slope * log_inv_eps_fit + intercept
    ss_res  = float(_np.sum((log_n_fit - y_pred) ** 2))
    ss_tot  = float(_np.sum((log_n_fit - log_n_fit.mean()) ** 2))
    r2      = 1.0 - ss_res / ss_tot if ss_tot > 0 else 0.0

    log_inv_eps_all = [round(math.log10(1.0 / e), 4) for e in eps_values]
    log_n_all       = [round(math.log10(n), 4) if n > 0 else 0.0 for n in n_values]

    fit_x = [round(math.log10(1.0 / e), 4) for e in valid_eps]
    fit_y = [round(slope * x + intercept, 4) for x in fit_x]

    # ── Per-feature box-counting ─────────────────────────────────────────────
    # Features are rasterised using the GLOBAL transform so pixel lengths are
    # comparable across all features and the 10-pixel threshold is meaningful.
    _MIN_PIXEL_LENGTH = 10.0

    per_feature: list[dict] = []
    for feat in features:
        geom  = feat.get("geometry")
        props = dict(feat.get("properties") or {})

        if not geom:
            per_feature.append({**props, "d_local": None, "n_boxes": None,
                                 "skipped": True, "skip_reason": "no geometry"})
            continue

        feat_segs = _extract_segments({"type": "Feature", "geometry": geom, "properties": {}})
        if not feat_segs:
            per_feature.append({**props, "d_local": None, "n_boxes": None,
                                 "skipped": True, "skip_reason": "no line segments"})
            continue

        total_px = sum(_pixel_length(x0, y0, x1, y1, transform) for x0, y0, x1, y1 in feat_segs)
        if total_px < _MIN_PIXEL_LENGTH:
            per_feature.append({**props, "d_local": None, "n_boxes": None,
                                 "skipped": True,
                                 "skip_reason": f"too short ({total_px:.1f} px < {_MIN_PIXEL_LENGTH} px)"})
            continue

        feat_grid    = _rasterise_feature(feat_segs, transform, _GRID_SIZE)
        local_result = _compute_fractal(feat_grid)

        if local_result is None:
            per_feature.append({**props, "d_local": None, "n_boxes": None,
                                 "skipped": True, "skip_reason": "insufficient box-count data"})
        else:
            d_local, _ = local_result
            n_boxes = sum(1 for n in [_box_count(feat_grid, e) for e in eps_values] if n > 0)
            per_feature.append({**props, "d_local": d_local, "n_boxes": n_boxes, "skipped": False})

    return FaultFractalResponse(
        fractal_dimension=round(slope, 4),
        r_squared=round(r2, 4),
        n_features=n_features,
        n_segments=len(segments),
        grid_size=_GRID_SIZE,
        eps_values=eps_values,
        n_values=n_values,
        log_inv_eps=log_inv_eps_all,
        log_n=log_n_all,
        fit_x=fit_x,
        fit_y=fit_y,
        features=features,
        per_feature=per_feature,
    )


_MS_PER_DAY = 86_400_000  # milliseconds in one day


@router.post("/timeseries", response_model=TimeseriesResponse)
def timeseries(body: TimeseriesRequest):
    """
    Slide a time window across the earthquake catalog and compute b-value and
    fractal dimension D2 for each window. Also extract mainshock events
    (magnitude >= mainshock_magnitude) for use as vertical markers on charts.

    Algorithm:
    1. Validate and sort events by time (Unix ms).
    2. Extract mainshocks: events with magnitude >= mainshock_magnitude.
    3. Determine the overall time span [t_start, t_end].
    4. Step through windows of width `window_days` in increments of `step_days`.
    5. For each window, collect events whose time falls within [win_start, win_end).
    6. Skip windows with fewer than `min_events` events (default 30).
    7. Compute Mc (MAXC), b-value (Aki MLE), and D2 (correlation integral).
    8. Record the window centre date, b, D2, and event count.

    Returns { windows: [...], mainshocks: [...] }.
    """
    if not body.events:
        raise HTTPException(status_code=422, detail="Event list must not be empty.")
    if body.window_days < 1:
        raise HTTPException(status_code=422, detail="window_days must be >= 1.")
    if body.step_days < 1:
        raise HTTPException(status_code=422, detail="step_days must be >= 1.")

    # Drop events with null magnitude and sort by time
    valid = sorted(
        [e for e in body.events if e.magnitude is not None],
        key=lambda e: e.time,
    )
    if not valid:
        raise HTTPException(status_code=422, detail="No events with valid magnitude found.")

    # Extract mainshocks
    mainshocks: List[MainshockEvent] = [
        MainshockEvent(
            time=e.time,
            magnitude=e.magnitude,
            latitude=e.latitude,
            longitude=e.longitude,
        )
        for e in valid
        if e.magnitude >= body.mainshock_magnitude
    ]
    # Sort mainshocks chronologically
    mainshocks.sort(key=lambda m: m.time)

    t_start_ms = valid[0].time
    t_end_ms   = valid[-1].time
    window_ms  = body.window_days * _MS_PER_DAY
    step_ms    = body.step_days   * _MS_PER_DAY

    windows: List[TimeseriesPoint] = []
    win_start_ms = t_start_ms

    while win_start_ms + window_ms <= t_end_ms + step_ms:
        win_end_ms = win_start_ms + window_ms

        # Collect events in [win_start, win_end)
        window_events = [e for e in valid if win_start_ms <= e.time < win_end_ms]

        if len(window_events) >= body.min_events:
            mags = [e.magnitude for e in window_events]

            try:
                mc = _estimate_mc_maxc(mags)
                b  = _aki_b_value(mags, mc)
                inputs = [
                    EarthquakeInput(
                        latitude=e.latitude,
                        longitude=e.longitude,
                        magnitude=e.magnitude,
                    )
                    for e in window_events
                ]
                d2, _, _ = _correlation_fractal_dimension(inputs)
            except ValueError:
                # Window doesn't have enough variance — skip silently
                win_start_ms += step_ms
                continue

            center_ms = win_start_ms + window_ms // 2
            center_date = datetime.fromtimestamp(
                center_ms / 1000, tz=timezone.utc
            ).strftime("%Y-%m-%d")

            # Expanding-window rolling stats for D2
            all_d2 = [w.d2 for w in windows] + [d2]
            n_d2 = len(all_d2)
            d2_mean = sum(all_d2) / n_d2
            d2_std  = (sum((v - d2_mean) ** 2 for v in all_d2) / (n_d2 - 1)) ** 0.5 if n_d2 >= 2 else 0.0

            # Expanding-window rolling stats for b-value
            all_b = [w.b_value for w in windows] + [b]
            n_b   = len(all_b)
            b_mean = sum(all_b) / n_b
            b_std  = (sum((v - b_mean) ** 2 for v in all_b) / (n_b - 1)) ** 0.5 if n_b >= 2 else 0.0

            windows.append(
                TimeseriesPoint(
                    window_center_date=center_date,
                    b_value=round(b, 4),
                    d2=round(d2, 4),
                    n_events=len(window_events),
                    d2_rolling_mean=round(d2_mean, 4),
                    d2_rolling_std=round(d2_std, 4),
                    b_rolling_mean=round(b_mean, 4),
                    b_rolling_std=round(b_std, 4),
                )
            )

        win_start_ms += step_ms

    return TimeseriesResponse(windows=windows, mainshocks=mainshocks)

app.include_router(router)
app.mount("/", StaticFiles(directory="frontend/dist", html=True), name="static")
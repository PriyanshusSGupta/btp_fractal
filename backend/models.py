from pydantic import BaseModel
from typing import List, Optional


class EarthquakeEvent(BaseModel):
    id: str
    latitude: float
    longitude: float
    depth: float
    magnitude: Optional[float]
    time: Optional[int]  # Unix timestamp in milliseconds (as returned by USGS)


class EarthquakeInput(BaseModel):
    latitude: float
    longitude: float
    magnitude: float


class SpatialWindow(BaseModel):
    name: str
    events: List[EarthquakeInput]


class AnalyzeRequest(BaseModel):
    events: List[EarthquakeInput]
    windows: Optional[List[SpatialWindow]] = None  # optional spatial sub-regions for D2=X*b+Y fit


class CorrelationIntegral(BaseModel):
    r_km: List[float]       # distance thresholds in km
    C_r: List[float]        # normalised correlation integral C(r) at each threshold


class AnalyzeResponse(BaseModel):
    mc: float
    b_value: float
    event_count: int
    d2: float                                    # correlation fractal dimension
    correlation_integral: CorrelationIntegral    # r and C(r) values for plotting
    hazard_classification: str                   # classify_hazard result
    d2_b_relationship: Optional[str]             # "D2 = X*b + Y" or null if < 2 windows


class TimeseriesEventInput(BaseModel):
    latitude: float
    longitude: float
    magnitude: float
    time: int  # Unix timestamp in milliseconds


class TimeseriesRequest(BaseModel):
    events: List[TimeseriesEventInput]
    window_days: int = 90   # width of each sliding window in days
    step_days: int = 30     # step between window starts in days
    min_events: int = 30    # skip windows with fewer events than this
    mainshock_magnitude: float = 5.5  # events at or above this are returned as mainshocks


class MainshockEvent(BaseModel):
    time: int        # Unix timestamp in milliseconds
    magnitude: float
    latitude: float
    longitude: float


class TimeseriesPoint(BaseModel):
    window_center_date: str  # ISO 8601 date string, e.g. "2022-06-15"
    b_value: float
    d2: float
    n_events: int
    d2_rolling_mean: float   # expanding-window mean of D2 up to this point
    d2_rolling_std: float    # expanding-window std dev of D2 up to this point
    b_rolling_mean: float    # expanding-window mean of b-value up to this point
    b_rolling_std: float     # expanding-window std dev of b-value up to this point


class TimeseriesResponse(BaseModel):
    windows: List[TimeseriesPoint]
    mainshocks: List[MainshockEvent]


class FaultFractalResponse(BaseModel):
    fractal_dimension: float          # box-counting fractal dimension D_f (slope of log N vs log 1/eps)
    r_squared: float                  # R² of the log-log polyfit
    n_features: int                   # number of fault features parsed from the GeoJSON
    n_segments: int                   # total line segments rasterised
    grid_size: int                    # pixel size of the raster grid (always 1024)
    eps_values: List[float]           # box sizes (eps) used — same as box_sizes, kept for naming clarity
    n_values: List[int]               # N(eps): non-empty box counts at each eps
    log_inv_eps: List[float]          # log10(1/eps) — x-axis for the log-log plot
    log_n: List[float]                # log10(N)    — y-axis for the log-log plot
    fit_x: List[float]                # x values of the fitted line overlay
    fit_y: List[float]                # y values of the fitted line overlay
    features: List[dict]              # original GeoJSON features for map display
    per_feature: List[dict]           # per-feature results: properties + d_local + n_boxes + skipped

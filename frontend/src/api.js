import axios from 'axios'

const client = axios.create({ baseURL: '/api' })

/**
 * GET /catalog — fetch earthquakes from USGS via the backend.
 * @param {Object} params - { minlat, maxlat, minlon, maxlon, starttime, endtime, minmagnitude }
 */
export async function fetchCatalog(params) {
  const { data } = await client.get('/catalog', { params })
  return data
}

/**
 * POST /analyze — compute Mc, b-value, D2, hazard classification.
 * @param {Array}  events  - [{ latitude, longitude, magnitude }, ...]
 * @param {Array}  windows - optional [{ name, events: [...] }, ...]
 */
export async function analyzeEvents(events, windows = null) {
  const body = { events }
  if (windows && windows.length >= 2) body.windows = windows
  const { data } = await client.post('/analyze', body)
  return data
}

/**
 * POST /timeseries — sliding-window b-value and D2 time series.
 * @param {Array}  events              - [{ latitude, longitude, magnitude, time }, ...]
 * @param {Object} opts
 * @param {number} opts.window_days         - window width in days (default 90)
 * @param {number} opts.step_days           - step between windows in days (default 30)
 * @param {number} opts.min_events          - minimum events per window (default 30)
 * @param {number} opts.mainshock_magnitude - magnitude threshold for mainshocks (default 5.5)
 * @returns {{ windows: TimeseriesPoint[], mainshocks: MainshockEvent[] }}
 */
export async function fetchTimeseries(events, opts = {}) {
  const body = {
    events,
    window_days:         opts.window_days         ?? 90,
    step_days:           opts.step_days           ?? 30,
    min_events:          opts.min_events          ?? 30,
    mainshock_magnitude: opts.mainshock_magnitude ?? 5.5,
  }
  const { data } = await client.post('/timeseries', body)
  return data
}
/**
 * POST /catalog/riseq — fetch earthquakes from NCS India RISEQ archive.
 *
 * The Sidebar passes dates in ISO format (YYYY-MM-DD). The RISEQ backend
 * expects DD-MM-YYYY, so we convert here before sending.
 *
 * @param {Object} params
 * @param {string} params.starttime    - ISO date, e.g. "2015-01-01"
 * @param {string} params.endtime      - ISO date, e.g. "2015-04-24"
 * @param {string} [params.region]     - RISEQ region code, default "I" (India)
 * @param {number} [params.mag_min]    - minimum magnitude, default 2.5
 * @param {number} [params.mag_max]    - maximum magnitude, default 10
 * @param {number} [params.depth_min]  - minimum depth km, default 0
 * @param {number} [params.depth_max]  - maximum depth km, default 1000
 */
export async function fetchCatalogRiseq(params) {
  // Convert ISO dates (YYYY-MM-DD) → DD-MM-YYYY as required by the RISEQ payload
  const toRiseqDate = (iso) => {
    const [y, m, d] = iso.split('-')
    return `${d}-${m}-${y}`
  }

  const query = {
    start_time: toRiseqDate(params.starttime),
    end_time:   toRiseqDate(params.endtime),
    region:     params.region    ?? 'I',
    mag_min:    params.mag_min   ?? 2.5,
    mag_max:    params.mag_max   ?? 10,
    depth_min:  params.depth_min ?? 0,
    depth_max:  params.depth_max ?? 1000,
  }

  const { data } = await client.post('/catalog/riseq', null, { params: query })
  return data
}

export async function uploadCsv(file) {
  const form = new FormData()
  form.append('file', file)
  const { data } = await client.post('/upload', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return data
}

/**
 * POST /fault-fractal — upload a GeoJSON file and compute box-counting fractal dimension.
 * @param {File} file - .geojson or .json file with LineString/MultiLineString features
 * @returns {FaultFractalResponse}
 */
export async function uploadFaultGeoJSON(file) {
  const form = new FormData()
  form.append('file', file)
  const { data } = await client.post('/fault-fractal', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  })
  return data
}

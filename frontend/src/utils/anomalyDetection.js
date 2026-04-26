const PRECURSOR_DAYS = 90
const MS_PER_DAY     = 86_400_000

/**
 * For each mainshock, find the sliding windows whose centre date falls in the
 * 90-day period immediately before the mainshock, then check whether any of
 * those windows had:
 *   - D2  more than 1 std dev below its rolling mean  (d2 < d2_rolling_mean - d2_rolling_std)
 *   - b   more than 1 std dev below its rolling mean  (b  < b_rolling_mean  - b_rolling_std)
 *
 * @param {Array<{
 *   window_center_date: string,
 *   d2: number, b_value: number,
 *   d2_rolling_mean: number, d2_rolling_std: number,
 *   b_rolling_mean: number,  b_rolling_std: number,
 * }>} windows
 * @param {Array<{ time: number, magnitude: number }>} mainshocks
 */
export function detectAnomalies(windows, mainshocks) {
  return mainshocks.map((shock) => {
    const shockMs     = shock.time
    const windowStart = shockMs - PRECURSOR_DAYS * MS_PER_DAY

    const precursorWindows = windows.filter((w) => {
      const wMs = new Date(w.window_center_date).getTime()
      return wMs >= windowStart && wMs < shockMs
    })

    if (precursorWindows.length === 0) {
      return {
        mainshockDate:    new Date(shockMs).toISOString().slice(0, 10),
        magnitude:        shock.magnitude,
        anomaly:          false,
        minD2:            null,
        minB:             null,
        d2Threshold:      null,
        bThreshold:       null,
        precursorWindows: [],
      }
    }

    const minD2 = Math.min(...precursorWindows.map((w) => w.d2))
    const minB  = Math.min(...precursorWindows.map((w) => w.b_value))

    // Use the last precursor window's stats as the reference baseline
    // (most data points, closest to the mainshock)
    const last = precursorWindows[precursorWindows.length - 1]
    const d2Threshold = (last.d2_rolling_mean ?? 0) - (last.d2_rolling_std ?? 0)
    const bThreshold  = (last.b_rolling_mean  ?? 0) - (last.b_rolling_std  ?? 0)

    const d2Anomaly = minD2 < d2Threshold
    const bAnomaly  = minB  < bThreshold
    const anomaly   = d2Anomaly || bAnomaly

    return {
      mainshockDate:    new Date(shockMs).toISOString().slice(0, 10),
      magnitude:        shock.magnitude,
      anomaly,
      minD2:            parseFloat(minD2.toFixed(4)),
      minB:             parseFloat(minB.toFixed(4)),
      d2Threshold:      parseFloat(d2Threshold.toFixed(4)),
      bThreshold:       parseFloat(bThreshold.toFixed(4)),
      precursorWindows,
    }
  })
}

/**
 * Return dates where D2 drops more than 1σ below its rolling mean.
 * Used by D2TimeseriesChart to place white square markers.
 */
export function getD2AnomalyDates(windows) {
  return windows
    .filter((w) => w.d2_rolling_mean != null && w.d2_rolling_std != null
      && w.d2 < w.d2_rolling_mean - w.d2_rolling_std)
    .map((w) => w.window_center_date)
}

/**
 * Return dates where b-value drops more than 1σ below its rolling mean.
 * Used by BValueTimeseriesChart to place white square markers.
 */
export function getBValueAnomalyDates(windows) {
  return windows
    .filter((w) => w.b_rolling_mean != null && w.b_rolling_std != null
      && w.b_value < w.b_rolling_mean - w.b_rolling_std)
    .map((w) => w.window_center_date)
}

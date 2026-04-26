import { useState, useEffect } from 'react'
import { fetchTimeseries } from '../api'

const DEFAULT_PARAMS = {
  window_days:         90,
  step_days:           30,
  mainshock_magnitude: 5.5,
  min_events:          10,
}

export default function PrecursorMonitor({ events, onResult, externalParams }) {
  const [params, setParams]   = useState(DEFAULT_PARAMS)
  const [loading, setLoading] = useState(false)
  const [error, setError]     = useState(null)

  // When ValidationMode runs Load & Analyze, it passes the preset's timeseries
  // params here so the input fields update to match what was actually used.
  // This ensures a subsequent manual "Run" uses the same settings.
  useEffect(() => {
    if (!externalParams) return
    setParams((p) => ({ ...p, ...externalParams }))
  }, [externalParams])

  function handleChange(e) {
    const { name, value } = e.target
    setParams((p) => ({ ...p, [name]: parseFloat(value) }))
  }

  async function handleRun() {
    if (!events.length) return

    // Backend expects { latitude, longitude, magnitude, time }
    const inputs = events
      .filter((e) => e.magnitude != null && e.time != null)
      .map((e) => ({
        latitude:  e.latitude,
        longitude: e.longitude,
        magnitude: e.magnitude,
        time:      e.time,
      }))

    if (inputs.length < params.min_events) {
      setError(`Need at least ${params.min_events} events with valid magnitude and time to run the analysis.`)
      return
    }

    setLoading(true)
    setError(null)
    try {
      const result = await fetchTimeseries(inputs, params)
      onResult(result)
    } catch (err) {
      setError(err.response?.data?.detail ?? err.message)
    } finally {
      setLoading(false)
    }
  }

  const canRun = events.length > 0 && !loading

  return (
    <div className="flex flex-col gap-4 p-4 bg-gray-900 border-b border-gray-700">

      {/* ── Controls row ── */}
      <div className="flex flex-wrap items-end gap-3">

        <NumberInput
          label="Window (days)"
          name="window_days"
          value={params.window_days}
          onChange={handleChange}
          min={7}
          max={3650}
          step={1}
        />

        <NumberInput
          label="Step (days)"
          name="step_days"
          value={params.step_days}
          onChange={handleChange}
          min={1}
          max={365}
          step={1}
        />

        <NumberInput
          label="Mainshock threshold M ≥"
          name="mainshock_magnitude"
          value={params.mainshock_magnitude}
          onChange={handleChange}
          min={0}
          max={10}
          step={0.1}
        />

        <NumberInput
          label="Min events/window"
          name="min_events"
          value={params.min_events}
          onChange={handleChange}
          min={3}
          max={200}
          step={1}
        />

        {/* Run button */}
        <button
          onClick={handleRun}
          disabled={!canRun}
          className="flex items-center gap-2 bg-violet-600 hover:bg-violet-500 disabled:opacity-40
                     disabled:cursor-not-allowed rounded px-4 py-1.5 text-sm font-semibold
                     transition-colors cursor-pointer whitespace-nowrap"
        >
          {loading ? (
            <>
              <Spinner />
              Computing…
            </>
          ) : (
            <>
              <span>▶</span>
              Run Time-Series Analysis
            </>
          )}
        </button>

        {/* Event count badge */}
        {events.length > 0 && (
          <span className="text-xs text-gray-400 self-center">
            {events.length} events loaded
          </span>
        )}
        {events.length === 0 && (
          <span className="text-xs text-yellow-500 self-center">
            ⚠ Load a catalog in the Spatial Analysis tab first
          </span>
        )}
      </div>

      {/* ── Error ── */}
      {error && (
        <p className="text-sm text-red-400 bg-red-950/50 rounded px-3 py-2">
          ⚠ {error}
        </p>
      )}
    </div>
  )
}

/* ── Small reusable input ── */
function NumberInput({ label, name, value, onChange, min, max, step }) {
  return (
    <label className="flex flex-col gap-0.5 text-xs">
      <span className="text-gray-400 whitespace-nowrap">{label}</span>
      <input
        type="number"
        name={name}
        value={value}
        onChange={onChange}
        min={min}
        max={max}
        step={step}
        className="w-24 bg-gray-800 border border-gray-600 rounded px-2 py-1 text-sm
                   focus:outline-none focus:border-violet-500 text-gray-100"
      />
    </label>
  )
}

/* ── Spinner ── */
function Spinner() {
  return (
    <svg
      className="animate-spin w-4 h-4 text-white"
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
      />
    </svg>
  )
}

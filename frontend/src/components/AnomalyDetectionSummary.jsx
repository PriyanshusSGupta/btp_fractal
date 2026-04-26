import { useMemo } from 'react'
import { detectAnomalies } from '../utils/anomalyDetection'

// How much context to show around the mainshock when zooming
const PRECURSOR_DAYS = 120   // look-back before mainshock
const AFTER_DAYS     = 20    // look-forward after mainshock

export default function AnomalyDetectionSummary({ windows, mainshocks, onFocusAnomaly }) {
  const results = useMemo(
    () => detectAnomalies(windows, mainshocks),
    [windows, mainshocks]
  )

  if (results.length === 0) return null

  const anomalyCount = results.filter((r) => r.anomaly).length

  function handleCardClick(mainshockDate) {
    if (!onFocusAnomaly) return
    const shockMs   = new Date(mainshockDate).getTime()
    const startDate = new Date(shockMs - PRECURSOR_DAYS * 86_400_000).toISOString().slice(0, 10)
    const endDate   = new Date(shockMs + AFTER_DAYS     * 86_400_000).toISOString().slice(0, 10)
    onFocusAnomaly([startDate, endDate])
  }

  return (
    <div className="flex flex-col gap-3 px-6 py-4 border-t border-gray-700 shrink-0">

      {/* Section header */}
      <div className="flex items-center gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-widest text-gray-400">
          Anomaly Detection
        </h2>
        {anomalyCount > 0 ? (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-red-800 text-red-200">
            {anomalyCount} anomal{anomalyCount === 1 ? 'y' : 'ies'} detected
          </span>
        ) : (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-gray-700 text-gray-400">
            No anomalies
          </span>
        )}
        {onFocusAnomaly && (
          <span className="text-[10px] text-gray-600 italic">click a card to zoom charts</span>
        )}
      </div>

      {/* One card per mainshock */}
      <div className="flex flex-col gap-2">
        {results.map((r) =>
          r.anomaly ? (
            <AnomalyCard
              key={r.mainshockDate + r.magnitude}
              result={r}
              onClick={() => handleCardClick(r.mainshockDate)}
            />
          ) : (
            <ClearCard
              key={r.mainshockDate + r.magnitude}
              result={r}
              onClick={() => handleCardClick(r.mainshockDate)}
            />
          )
        )}
      </div>
    </div>
  )
}

/* ── Red alert card ── */
function AnomalyCard({ result, onClick }) {
  const { mainshockDate, magnitude, minD2, minB, d2Threshold, bThreshold } = result

  const flags = []
  if (minD2 !== null && d2Threshold !== null && minD2 < d2Threshold)
    flags.push(`D₂ = ${minD2} (threshold ${d2Threshold})`)
  if (minB !== null && bThreshold !== null && minB < bThreshold)
    flags.push(`b = ${minB} (threshold ${bThreshold})`)

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex gap-3 items-start bg-red-950/60 hover:bg-red-900/60 border border-red-700
                 hover:border-red-500 rounded-lg px-4 py-3 text-left w-full transition-colors
                 cursor-pointer group"
    >
      <span className="text-red-400 text-lg leading-none mt-0.5 shrink-0" aria-hidden>⚠</span>
      <div className="flex flex-col gap-0.5 flex-1">
        <p className="text-sm font-semibold text-red-300 group-hover:text-red-200">
          Precursory anomaly detected before M{magnitude.toFixed(1)} on {mainshockDate}
        </p>
        <p className="text-xs text-red-400">
          {flags.join('  ·  ')} — anomalous in the 90-day precursor window
        </p>
      </div>
      <span className="text-[10px] text-red-700 group-hover:text-red-400 self-center shrink-0 transition-colors">
        zoom →
      </span>
    </button>
  )
}

/* ── Grey no-signal card ── */
function ClearCard({ result, onClick }) {
  const { mainshockDate, magnitude, precursorWindows } = result

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex gap-3 items-start bg-gray-800/60 hover:bg-gray-700/60 border border-gray-700
                 hover:border-gray-500 rounded-lg px-4 py-3 text-left w-full transition-colors
                 cursor-pointer group"
    >
      <span className="text-gray-500 text-lg leading-none mt-0.5 shrink-0" aria-hidden>○</span>
      <div className="flex flex-col gap-0.5 flex-1">
        <p className="text-sm font-medium text-gray-300 group-hover:text-gray-200">
          No significant precursory signal detected before M{magnitude.toFixed(1)} on {mainshockDate}
        </p>
        {precursorWindows.length === 0 && (
          <p className="text-xs text-gray-500">
            No sliding windows found in the 90-day precursor period
          </p>
        )}
      </div>
      <span className="text-[10px] text-gray-700 group-hover:text-gray-500 self-center shrink-0 transition-colors">
        zoom →
      </span>
    </button>
  )
}

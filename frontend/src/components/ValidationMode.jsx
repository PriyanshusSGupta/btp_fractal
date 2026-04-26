import { useState } from 'react'
import { VALIDATION_PRESETS } from '../data/validationPresets'

export default function ValidationMode({ onLoadAndAnalyze, loading }) {
  const [selectedId, setSelectedId] = useState('')
  const [expanded, setExpanded]     = useState(false)

  const preset = VALIDATION_PRESETS.find((p) => p.id === selectedId) ?? null

  function handleSelect(e) {
    setSelectedId(e.target.value)
    setExpanded(false)
  }

  function handleLoadAndAnalyze() {
    if (!preset) return
    onLoadAndAnalyze(preset.catalog, preset.timeseries)
  }

  return (
    <div className={`flex flex-col gap-3 rounded-lg border p-3 transition-colors ${
      expanded || preset ? 'border-amber-600/60 bg-amber-950/20' : 'border-gray-700 bg-gray-800/30'
    }`}>

      {/* Header row — toggle */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex items-center justify-between w-full cursor-pointer group"
      >
        <div className="flex items-center gap-2">
          <span className="text-amber-400 text-base">🔬</span>
          <span className="text-xs font-semibold text-gray-300 group-hover:text-white transition-colors">
            Validation Mode
          </span>
          <span className="text-[10px] text-gray-500">— compare against historical events</span>
        </div>
        <span className="text-gray-500 text-xs">{expanded ? '▲' : '▼'}</span>
      </button>

      {/* Body — shown when expanded or a preset is selected */}
      {(expanded || preset) && (
        <div className="flex flex-col gap-3">

          {/* Preset dropdown */}
          <label className="flex flex-col gap-0.5 text-xs">
            <span className="text-gray-400">Historical earthquake</span>
            <select
              value={selectedId}
              onChange={handleSelect}
              className="bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-sm
                         text-gray-100 focus:outline-none focus:border-amber-500 cursor-pointer"
            >
              <option value="">— select an event —</option>
              {VALIDATION_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          </label>

          {preset && (
            <>
              {/* Region summary */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-0.5 text-[10px] text-gray-400 bg-gray-800 rounded px-3 py-2">
                <span>Lat: {preset.catalog.minlat}° – {preset.catalog.maxlat}°</span>
                <span>Lon: {preset.catalog.minlon}° – {preset.catalog.maxlon}°</span>
                <span>From: {preset.catalog.starttime}</span>
                <span>To: {preset.catalog.endtime}</span>
                <span>Min M: {preset.catalog.minmagnitude}</span>
                <span>Mainshock M≥: {preset.timeseries.mainshock_magnitude}</span>
                <span>Min events/window: {preset.timeseries.min_events ?? 10}</span>
              </div>

              {/* Load & Analyze button */}
              <button
                type="button"
                onClick={handleLoadAndAnalyze}
                disabled={loading}
                className="flex items-center justify-center gap-2 bg-amber-600 hover:bg-amber-500
                           disabled:opacity-40 disabled:cursor-not-allowed rounded py-1.5
                           text-sm font-semibold transition-colors cursor-pointer"
              >
                {loading ? (
                  <>
                    <Spinner />
                    Loading catalog &amp; analysing…
                  </>
                ) : (
                  '⚡ Load & Analyze'
                )}
              </button>

              {/* Literature reference */}
              <div className="flex flex-col gap-1">
                <p className="text-[10px] font-semibold uppercase tracking-widest text-amber-500">
                  Expected result (literature)
                </p>
                <div className="bg-gray-900 border border-amber-900/50 rounded px-3 py-2
                                text-[11px] text-gray-300 leading-relaxed whitespace-pre-wrap">
                  {preset.literature}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}

function Spinner() {
  return (
    <svg className="animate-spin w-4 h-4" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
    </svg>
  )
}

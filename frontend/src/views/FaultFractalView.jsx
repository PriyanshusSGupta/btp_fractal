import { useState, useRef, useMemo } from 'react'
import { MapContainer, TileLayer, Polyline, Tooltip } from 'react-leaflet'
import Plotly from 'react-plotly.js'
import { uploadFaultGeoJSON } from '../api'

const Plot = Plotly.default ?? Plotly

// ── Colour scale: blue (low D) → red (high D) ──────────────────────────────
// Interpolates through blue → cyan → green → yellow → red
function dToColor(d, dMin, dMax) {
  if (d == null || dMin === dMax) return '#94a3b8'   // slate-400 for skipped/unknown
  const t = Math.max(0, Math.min(1, (d - dMin) / (dMax - dMin)))

  // 5-stop gradient: blue → cyan → green → yellow → red
  const stops = [
    [0,   59, 130, 246],   // blue-500
    [0.25, 6, 182, 212],   // cyan-500
    [0.5,  34, 197, 94],   // green-500
    [0.75, 234, 179, 8],   // yellow-500
    [1,   239, 68, 68],    // red-500
  ]

  let lo = stops[0], hi = stops[stops.length - 1]
  for (let i = 0; i < stops.length - 1; i++) {
    if (t >= stops[i][0] && t <= stops[i + 1][0]) {
      lo = stops[i]; hi = stops[i + 1]; break
    }
  }
  const span = hi[0] - lo[0]
  const u    = span === 0 ? 0 : (t - lo[0]) / span
  const r = Math.round(lo[1] + u * (hi[1] - lo[1]))
  const g = Math.round(lo[2] + u * (hi[2] - lo[2]))
  const b = Math.round(lo[3] + u * (hi[3] - lo[3]))
  return `rgb(${r},${g},${b})`
}

// Extract all coordinate rings from a GeoJSON geometry as arrays of [lat, lng]
function geometryToLatLngs(geometry) {
  if (!geometry) return []
  const rings = []

  function fromCoords(coords) {
    // coords is an array of [lng, lat] pairs
    rings.push(coords.map(([lng, lat]) => [lat, lng]))
  }

  if (geometry.type === 'LineString') {
    fromCoords(geometry.coordinates)
  } else if (geometry.type === 'MultiLineString') {
    geometry.coordinates.forEach(fromCoords)
  }
  return rings
}

// ── Fault trace map ─────────────────────────────────────────────────────────
function FaultMap({ features, perFeature }) {
  const { dMin, dMax } = useMemo(() => {
    const vals = perFeature.filter((f) => !f.skipped && f.d_local != null).map((f) => f.d_local)
    return vals.length
      ? { dMin: Math.min(...vals), dMax: Math.max(...vals) }
      : { dMin: 0, dMax: 1 }
  }, [perFeature])

  return (
    <div className="relative w-full h-full">
      <MapContainer center={[20, 78]} zoom={4} className="w-full h-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {features.map((feat, i) => {
          const pf      = perFeature[i] ?? {}
          const rings   = geometryToLatLngs(feat.geometry)
          const color   = dToColor(pf.d_local, dMin, dMax)
          const props   = feat.properties ?? {}
          // Try common name fields in GeoJSON fault datasets
          const name    = props.name ?? props.NAME ?? props.fault_name ?? props.FAULT_NAME
                       ?? props.id   ?? props.ID   ?? `Feature ${i + 1}`
          const dLabel  = pf.skipped
            ? `Skipped (${pf.skip_reason ?? 'unknown'})`
            : pf.d_local != null ? `D = ${pf.d_local}` : 'D = n/a'

          return rings.map((latlngs, j) => (
            <Polyline
              key={`${i}-${j}`}
              positions={latlngs}
              pathOptions={{ color, weight: 2, opacity: 0.85 }}
            >
              <Tooltip sticky>
                <div className="text-xs leading-5 min-w-[120px]">
                  <p className="font-bold text-sm">{name}</p>
                  <p style={{ color }}>{dLabel}</p>
                  {!pf.skipped && pf.n_boxes != null && (
                    <p className="text-gray-500">boxes: {pf.n_boxes}</p>
                  )}
                </div>
              </Tooltip>
            </Polyline>
          ))
        })}
      </MapContainer>

      {/* Colour scale legend */}
      <ColorLegend dMin={dMin} dMax={dMax} />
    </div>
  )
}

function ColorLegend({ dMin, dMax }) {
  const steps = 5
  return (
    <div
      style={{ position: 'absolute', bottom: 24, right: 12, zIndex: 1000 }}
      className="bg-gray-900/90 text-gray-100 text-xs rounded px-3 py-2 shadow-lg pointer-events-none"
    >
      <p className="font-semibold text-gray-300 mb-1.5">Local D</p>
      <div className="flex flex-col gap-1">
        {Array.from({ length: steps }, (_, i) => {
          const t = i / (steps - 1)
          const d = dMin + t * (dMax - dMin)
          return (
            <div key={i} className="flex items-center gap-2">
              <span
                style={{ background: dToColor(d, dMin, dMax) }}
                className="inline-block w-4 h-2 rounded-sm"
              />
              <span className="font-mono">{d.toFixed(2)}</span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Box-counting log-log chart ──────────────────────────────────────────────
function BoxCountChart({ result }) {
  const { log_inv_eps, log_n, fit_x, fit_y, fractal_dimension, r_squared } = result

  // Filter zero entries — can't plot log(0)
  const scatterX = [], scatterY = []
  for (let i = 0; i < log_inv_eps.length; i++) {
    if (log_n[i] > 0) { scatterX.push(log_inv_eps[i]); scatterY.push(log_n[i]) }
  }

  return (
    <Plot
      data={[
        // Actual data points — blue circles
        {
          type: 'scatter',
          mode: 'markers',
          x: scatterX,
          y: scatterY,
          marker: { color: '#3b82f6', size: 9, symbol: 'circle' },
          name: 'N(ε) data',
          hovertemplate: 'log(1/ε) = %{x:.3f}<br>log N = %{y:.3f}<extra></extra>',
        },
        // Fitted regression line — red dashed
        {
          type: 'scatter',
          mode: 'lines',
          x: fit_x,
          y: fit_y,
          line: { color: '#ef4444', width: 2, dash: 'dash' },
          name: `Fit (D = ${fractal_dimension})`,
          hovertemplate: 'Fit: %{y:.3f}<extra></extra>',
        },
      ]}
      layout={{
        title: {
          text: 'Box-Counting Fractal Dimension of Fault Network',
          font: { color: '#e5e7eb', size: 15 },
        },
        paper_bgcolor: '#111827',
        plot_bgcolor:  '#1f2937',
        font:   { color: '#9ca3af' },
        xaxis:  { title: 'log₁₀(1/ε)',  gridcolor: '#374151', zeroline: false },
        yaxis:  { title: 'log₁₀ N(ε)', gridcolor: '#374151', zeroline: false },
        legend: { font: { size: 11, color: '#9ca3af' }, bgcolor: 'rgba(0,0,0,0)' },
        // Annotation: D and R² in the top-left corner of the plot area
        annotations: [{
          x: 0.02,
          y: 0.97,
          xref: 'paper',
          yref: 'paper',
          text: `D = ${fractal_dimension},  R² = ${r_squared}`,
          showarrow: false,
          font: { color: '#f97316', size: 13, family: 'monospace' },
          xanchor: 'left',
          yanchor: 'top',
          bgcolor: 'rgba(0,0,0,0.5)',
          borderpad: 4,
        }],
        margin: { t: 50, r: 24, b: 56, l: 60 },
      }}
      config={{ responsive: true, displayModeBar: false }}
      style={{ width: '100%', height: '100%' }}
      useResizeHandler
    />
  )
}

// ── Main view ───────────────────────────────────────────────────────────────
export default function FaultFractalView() {
  const [result, setResult]     = useState(null)
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState(null)
  const [fileName, setFileName] = useState(null)
  const inputRef = useRef(null)

  async function handleFile(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setFileName(file.name)
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const data = await uploadFaultGeoJSON(file)
      setResult(data)
    } catch (err) {
      setError(err.response?.data?.detail ?? err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex-1 overflow-y-auto bg-gray-950 text-gray-100">

      {/* ── Header / upload bar ── */}
      <div className="sticky top-0 z-10 bg-gray-900 border-b border-gray-700 px-6 py-4 flex flex-wrap items-center gap-4">
        <div>
          <h2 className="text-sm font-semibold text-gray-200">Fault Fractal Dimension</h2>
          <p className="text-[11px] text-gray-500 mt-0.5">
            Upload a GeoJSON file with LineString / MultiLineString fault traces
          </p>
        </div>

        <label className="flex items-center gap-2 bg-emerald-700 hover:bg-emerald-600 rounded px-3 py-1.5 text-sm font-semibold cursor-pointer transition-colors">
          <svg xmlns="http://www.w3.org/2000/svg" className="w-4 h-4" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM6.293 6.707a1 1 0 010-1.414l3-3a1 1 0 011.414 0l3 3a1 1 0 01-1.414 1.414L11 5.414V13a1 1 0 11-2 0V5.414L7.707 6.707a1 1 0 01-1.414 0z" clipRule="evenodd" />
          </svg>
          {loading ? 'Computing…' : 'Upload Fault GeoJSON'}
          <input
            ref={inputRef}
            type="file"
            accept=".geojson,.json"
            onChange={handleFile}
            className="hidden"
            disabled={loading}
          />
        </label>

        {fileName && !loading && (
          <span className="text-xs text-gray-400">{fileName}</span>
        )}
        {loading && (
          <span className="text-xs text-violet-400 animate-pulse">Rasterising and computing…</span>
        )}
      </div>

      {/* ── Error ── */}
      {error && (
        <div className="mx-6 mt-4 bg-red-950/60 border border-red-700 rounded px-4 py-3 text-sm text-red-300">
          ⚠ {error}
        </div>
      )}

      {/* ── Empty state ── */}
      {!result && !loading && !error && (
        <div className="flex items-center justify-center py-32 text-gray-600">
          <div className="text-center flex flex-col items-center gap-3">
            <span className="text-5xl">🗂️</span>
            <p className="text-lg font-semibold text-gray-500">No file loaded</p>
            <p className="text-sm max-w-xs">
              Upload a GeoJSON file containing fault line geometries to compute
              the box-counting fractal dimension.
            </p>
          </div>
        </div>
      )}

      {/* ── Results ── */}
      {result && (
        <div className="flex flex-col gap-0">

          {/* Stats bar */}
          <div className="flex flex-wrap gap-6 px-6 py-4 border-b border-gray-800 bg-gray-900/50">
            <Stat label="Fractal Dimension D" value={result.fractal_dimension} color="text-emerald-400" large />
            <Stat label="R²"                  value={result.r_squared}         color="text-sky-400" />
            <Stat label="Features"            value={result.n_features}        color="text-gray-300" />
            <Stat label="Segments rasterised" value={result.n_segments}        color="text-gray-300" />
            <Stat label="Grid size"           value={`${result.grid_size}×${result.grid_size}`} color="text-gray-400" />
            <Stat
              label="Analysed / skipped"
              value={`${result.per_feature.filter((f) => !f.skipped).length} / ${result.per_feature.filter((f) => f.skipped).length}`}
              color="text-gray-300"
            />
          </div>

          {/* Map — full width */}
          <div style={{ height: '420px' }}>
            <FaultMap features={result.features} perFeature={result.per_feature} />
          </div>

          {/* Box-counting chart — full width, below the map */}
          <div className="border-t border-gray-700" style={{ height: '400px' }}>
            <BoxCountChart result={result} />
          </div>

          {/* Raw data table */}
          <div className="px-6 py-4 border-t border-gray-800">
            <p className="text-xs font-semibold uppercase tracking-widest text-gray-500 mb-2">
              Box-counting data
            </p>
            <div className="overflow-x-auto rounded border border-gray-700">
              <table className="w-full text-xs text-gray-300 border-collapse">
                <thead>
                  <tr className="bg-gray-800 text-gray-400 uppercase tracking-wider">
                    <th className="px-3 py-1.5 text-right">ε (px)</th>
                    <th className="px-3 py-1.5 text-right">N(ε)</th>
                    <th className="px-3 py-1.5 text-right">log₁₀(1/ε)</th>
                    <th className="px-3 py-1.5 text-right">log₁₀ N</th>
                  </tr>
                </thead>
                <tbody>
                  {result.eps_values.map((eps, i) => (
                    <tr key={eps} className={`border-t border-gray-700 ${i % 2 === 0 ? 'bg-gray-900' : 'bg-gray-800/50'}`}>
                      <td className="px-3 py-1 font-mono text-right">{eps}</td>
                      <td className="px-3 py-1 font-mono text-right text-emerald-300">{result.n_values[i]}</td>
                      <td className="px-3 py-1 font-mono text-right">{result.log_inv_eps[i]}</td>
                      <td className="px-3 py-1 font-mono text-right">{result.log_n[i]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}
    </div>
  )
}

function Stat({ label, value, color, large = false }) {
  return (
    <div className="flex flex-col">
      <span className="text-[10px] text-gray-500 uppercase tracking-widest">{label}</span>
      <span className={`font-bold tabular-nums ${color} ${large ? 'text-3xl' : 'text-lg'}`}>{value}</span>
    </div>
  )
}

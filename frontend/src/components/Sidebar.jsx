import { useState } from 'react'

// "last 10 years" is computed at runtime so it stays accurate
const today = new Date()
const tenYearsAgo = new Date(today)
tenYearsAgo.setFullYear(today.getFullYear() - 10)
const fmt = (d) => d.toISOString().slice(0, 10)

const PRESETS = [
  {
    label: 'Himalaya',
    emoji: '🏔️',
    params: { minlat: '26', maxlat: '37', minlon: '72', maxlon: '97', minmagnitude: '2.5' },
  },
  {
    label: 'Peninsular India',
    emoji: '🌊',
    params: { minlat: '8', maxlat: '24', minlon: '72', maxlon: '88', minmagnitude: '2.5' },
  },
  {
    label: 'Andaman & Nicobar',
    emoji: '🏝️',
    params: { minlat: '6', maxlat: '14', minlon: '92', maxlon: '94', minmagnitude: '2.5' },
  },
  {
    label: 'Kutch (Gujarat)',
    emoji: '🪨',
    params: { minlat: '22', maxlat: '25', minlon: '68', maxlon: '72', minmagnitude: '2.5' },
  },
]

// RISEQ region options — code maps to the backend `region` query param
const RISEQ_REGIONS = [
  { label: 'India (All)',          code: 'I'  },
  { label: 'Himalaya',             code: 'H'  },
  { label: 'Peninsular India',     code: 'PI' },
  { label: 'Northeast India',      code: 'NE' },
  { label: 'Indo-Gangetic Plain',  code: 'IG' },
  { label: 'Andaman & Nicobar',    code: 'AN' },
]

const DEFAULT_PARAMS = {
  minlat: '26',
  maxlat: '37',
  minlon: '72',
  maxlon: '97',
  starttime: fmt(tenYearsAgo),
  endtime: fmt(today),
  minmagnitude: '2.5',
}

const DEFAULT_RISEQ_PARAMS = {
  region:    'I',
  starttime: fmt(tenYearsAgo),
  endtime:   fmt(today),
  mag_min:   '2.5',
  mag_max:   '10',
  depth_min: '0',
  depth_max: '700',
}

const HAZARD_STYLES = {
  'High Hazard Zone':     { badge: 'bg-red-700 text-red-100',       dot: 'bg-red-500' },
  'Moderate Hazard Zone': { badge: 'bg-orange-700 text-orange-100', dot: 'bg-orange-400' },
  'Low Hazard Zone':      { badge: 'bg-green-800 text-green-100',   dot: 'bg-green-500' },
}

export default function Sidebar({
  onFetch, onUpload, onAnalyze,
  loading, results, analysis,
  // spatial props
  spatialMode, onToggleSpatial,
  radiusKm, onRadiusChange,
  spatialCenter, spatialCount,
  spatialAnalysis, spatialLoading,
  spatialHistory, onDownload,
}) {
  const [params, setParams] = useState(DEFAULT_PARAMS)
  const [errors, setErrors] = useState({})
  const [dataSource, setDataSource] = useState('usgs')          // 'usgs' | 'riseq'
  const [riseqParams, setRiseqParams] = useState(DEFAULT_RISEQ_PARAMS)
  const [riseqErrors, setRiseqErrors] = useState({})

  function applyPreset(preset) {
    setParams((p) => ({
      ...p,
      ...preset.params,
      starttime: fmt(tenYearsAgo),
      endtime: fmt(today),
    }))
    setErrors({})
  }

  function handleChange(e) {
    const { name, value } = e.target
    setParams((p) => ({ ...p, [name]: value }))
    setErrors((er) => ({ ...er, [name]: undefined }))
  }

  function handleRiseqChange(e) {
    const { name, value } = e.target
    setRiseqParams((p) => ({ ...p, [name]: value }))
    setRiseqErrors((er) => ({ ...er, [name]: undefined }))
  }

  function validate() {
    const errs = {}
    const minlat = parseFloat(params.minlat)
    const maxlat = parseFloat(params.maxlat)
    const minlon = parseFloat(params.minlon)
    const maxlon = parseFloat(params.maxlon)
    if (isNaN(minlat) || minlat < -90  || minlat > 90)  errs.minlat = 'Must be −90 to 90'
    if (isNaN(maxlat) || maxlat < -90  || maxlat > 90)  errs.maxlat = 'Must be −90 to 90'
    if (!isNaN(minlat) && !isNaN(maxlat) && minlat >= maxlat) errs.maxlat = 'Must be > Min Lat'
    if (isNaN(minlon) || minlon < -180 || minlon > 180) errs.minlon = 'Must be −180 to 180'
    if (isNaN(maxlon) || maxlon < -180 || maxlon > 180) errs.maxlon = 'Must be −180 to 180'
    if (!isNaN(minlon) && !isNaN(maxlon) && minlon >= maxlon) errs.maxlon = 'Must be > Min Lon'
    if (!params.starttime) errs.starttime = 'Required'
    if (!params.endtime)   errs.endtime   = 'Required'
    if (params.starttime && params.endtime && params.starttime > params.endtime)
      errs.endtime = 'Must be after start date'
    const minmag = parseFloat(params.minmagnitude)
    if (isNaN(minmag) || minmag < 0) errs.minmagnitude = 'Must be ≥ 0'
    return errs
  }

  function validateRiseq() {
    const errs = {}
    if (!riseqParams.starttime) errs.starttime = 'Required'
    if (!riseqParams.endtime)   errs.endtime   = 'Required'
    if (riseqParams.starttime && riseqParams.endtime && riseqParams.starttime > riseqParams.endtime)
      errs.endtime = 'Must be after start date'
    const magMin = parseFloat(riseqParams.mag_min)
    const magMax = parseFloat(riseqParams.mag_max)
    if (isNaN(magMin) || magMin < 0)  errs.mag_min = 'Must be ≥ 0'
    if (isNaN(magMax) || magMax > 10) errs.mag_max = 'Must be ≤ 10'
    if (!isNaN(magMin) && !isNaN(magMax) && magMin >= magMax) errs.mag_max = 'Must be > Min Mag'
    return errs
  }

  function handleFetch(e) {
    e.preventDefault()
    if (dataSource === 'riseq') {
      const errs = validateRiseq()
      if (Object.keys(errs).length) { setRiseqErrors(errs); return }
      onFetch({
        _source:   'riseq',
        region:    riseqParams.region,
        starttime: riseqParams.starttime,
        endtime:   riseqParams.endtime,
        mag_min:   parseFloat(riseqParams.mag_min),
        mag_max:   parseFloat(riseqParams.mag_max),
        depth_min: parseFloat(riseqParams.depth_min),
        depth_max: parseFloat(riseqParams.depth_max),
      })
    } else {
      const errs = validate()
      if (Object.keys(errs).length) { setErrors(errs); return }
      onFetch({
        _source:      'usgs',
        minlat:       parseFloat(params.minlat),
        maxlat:       parseFloat(params.maxlat),
        minlon:       parseFloat(params.minlon),
        maxlon:       parseFloat(params.maxlon),
        starttime:    params.starttime,
        endtime:      params.endtime,
        minmagnitude: parseFloat(params.minmagnitude),
      })
    }
  }

  function handleFile(e) {
    const file = e.target.files?.[0]
    if (file) onUpload(file)
  }

  const globalHazard = analysis
    ? (HAZARD_STYLES[analysis.hazard_classification] ?? HAZARD_STYLES['Low Hazard Zone'])
    : null

  const spatialHazard = spatialAnalysis
    ? (HAZARD_STYLES[spatialAnalysis.hazard_classification] ?? HAZARD_STYLES['Low Hazard Zone'])
    : null

  return (
    <aside className="w-[30%] min-w-[260px] h-screen overflow-y-auto bg-gray-900 text-gray-100 flex flex-col gap-4 p-4 border-r border-gray-700">
      <h1 className="text-lg font-bold tracking-wide text-emerald-400">🌍 Earthquake Catalog</h1>

      {/* ── Region selector ── */}
      <form onSubmit={handleFetch} className="flex flex-col gap-3">
        <SectionLabel>Region Selector</SectionLabel>

        {/* ── Data source toggle ── */}
        <div className="flex rounded overflow-hidden border border-gray-600 text-xs font-semibold">
          {[
            { id: 'usgs',  label: 'USGS API' },
            { id: 'riseq', label: 'NCS India (RISEQ)' },
          ].map(({ id, label }) => (
            <button
              key={id}
              type="button"
              onClick={() => setDataSource(id)}
              className={`flex-1 py-1.5 transition-colors cursor-pointer ${
                dataSource === id
                  ? 'bg-emerald-700 text-white'
                  : 'bg-gray-800 text-gray-400 hover:text-gray-200 hover:bg-gray-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* ── USGS fields ── */}
        {dataSource === 'usgs' && (
          <>
            <div className="grid grid-cols-2 gap-1.5">
              {PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="flex items-center gap-1.5 bg-gray-800 hover:bg-gray-700 border border-gray-600 hover:border-emerald-500 rounded px-2 py-1.5 text-left transition-colors cursor-pointer group"
                >
                  <span className="text-base leading-none">{preset.emoji}</span>
                  <span className="text-[11px] text-gray-300 group-hover:text-emerald-300 leading-tight font-medium">
                    {preset.label}
                  </span>
                </button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-x-2 gap-y-2">
              <NumberField label="Min Latitude"  name="minlat" value={params.minlat} onChange={handleChange} min={-90}  max={90}  step={0.1} placeholder="-90 to 90"   error={errors.minlat} />
              <NumberField label="Max Latitude"  name="maxlat" value={params.maxlat} onChange={handleChange} min={-90}  max={90}  step={0.1} placeholder="-90 to 90"   error={errors.maxlat} />
              <NumberField label="Min Longitude" name="minlon" value={params.minlon} onChange={handleChange} min={-180} max={180} step={0.1} placeholder="-180 to 180" error={errors.minlon} />
              <NumberField label="Max Longitude" name="maxlon" value={params.maxlon} onChange={handleChange} min={-180} max={180} step={0.1} placeholder="-180 to 180" error={errors.maxlon} />
            </div>
            <div className="grid grid-cols-2 gap-x-2 gap-y-2">
              <DateField label="Start Date" name="starttime" value={params.starttime} onChange={handleChange} error={errors.starttime} />
              <DateField label="End Date"   name="endtime"   value={params.endtime}   onChange={handleChange} error={errors.endtime} />
            </div>
            <NumberField label="Min Magnitude" name="minmagnitude" value={params.minmagnitude} onChange={handleChange} min={0} max={10} step={0.1} placeholder="0 – 10" error={errors.minmagnitude} />
          </>
        )}

        {/* ── RISEQ fields ── */}
        {dataSource === 'riseq' && (
          <>
            <label className="flex flex-col gap-0.5 text-xs">
              <span className="text-gray-400">Region</span>
              <select
                name="region"
                value={riseqParams.region}
                onChange={handleRiseqChange}
                className="bg-gray-800 border border-gray-600 rounded px-2 py-1.5 text-sm text-gray-100 focus:outline-none focus:border-emerald-500 cursor-pointer"
              >
                {RISEQ_REGIONS.map((r) => (
                  <option key={r.code} value={r.code}>{r.label}</option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-x-2 gap-y-2">
              <DateField label="Start Date" name="starttime" value={riseqParams.starttime} onChange={handleRiseqChange} error={riseqErrors.starttime} />
              <DateField label="End Date"   name="endtime"   value={riseqParams.endtime}   onChange={handleRiseqChange} error={riseqErrors.endtime} />
            </div>

            <div className="grid grid-cols-2 gap-x-2 gap-y-2">
              <NumberField label="Min Magnitude" name="mag_min" value={riseqParams.mag_min} onChange={handleRiseqChange} min={0}   max={10}   step={0.1} placeholder="0 – 10"   error={riseqErrors.mag_min} />
              <NumberField label="Max Magnitude" name="mag_max" value={riseqParams.mag_max} onChange={handleRiseqChange} min={0}   max={10}   step={0.1} placeholder="0 – 10"   error={riseqErrors.mag_max} />
              <NumberField label="Min Depth (km)" name="depth_min" value={riseqParams.depth_min} onChange={handleRiseqChange} min={0} max={1000} step={1}   placeholder="0 – 1000" />
              <NumberField label="Max Depth (km)" name="depth_max" value={riseqParams.depth_max} onChange={handleRiseqChange} min={0} max={1000} step={1}   placeholder="0 – 1000" />
            </div>

            <p className="text-[10px] text-gray-500 italic">
              NCS India catalog — India region only. No bounding box filter.
            </p>
          </>
        )}

        <button
          type="submit"
          disabled={loading}
          className="mt-1 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded py-1.5 text-sm font-semibold transition-colors cursor-pointer"
        >
          {loading ? 'Loading…' : 'Fetch Data'}
        </button>
      </form>

      {/* ── CSV upload ── */}
      <div className="flex flex-col gap-1">
        <SectionLabel>Upload CSV</SectionLabel>
        <input
          type="file"
          accept=".csv"
          onChange={handleFile}
          className="text-xs text-gray-300 file:mr-2 file:py-1 file:px-2 file:rounded file:border-0 file:bg-gray-700 file:text-gray-200 hover:file:bg-gray-600 cursor-pointer"
        />
      </div>

      {/* ── Events summary ── */}
      {results.length > 0 && (
        <div className="text-xs text-gray-300 bg-gray-800 rounded p-2 flex flex-col gap-0.5">
          <p className="font-semibold text-gray-200">Events loaded: {results.length}</p>
          <p>
            Mag range:{' '}
            {Math.min(...results.map((e) => e.magnitude ?? 0)).toFixed(1)}
            {' – '}
            {Math.max(...results.map((e) => e.magnitude ?? 0)).toFixed(1)}
          </p>
        </div>
      )}

      {/* ── Spatial Analysis Mode ── */}
      {results.length > 0 && (
        <div className={`flex flex-col gap-3 rounded-lg p-3 border transition-colors ${
          spatialMode ? 'border-violet-500 bg-violet-950/40' : 'border-gray-700 bg-gray-800/40'
        }`}>
          {/* Toggle row */}
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-gray-200">Spatial Analysis Mode</p>
              <p className="text-[10px] text-gray-500 mt-0.5">Click map to analyse a circle</p>
            </div>
            <button
              type="button"
              onClick={onToggleSpatial}
              className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer focus:outline-none ${
                spatialMode ? 'bg-violet-500' : 'bg-gray-600'
              }`}
              role="switch"
              aria-checked={spatialMode}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                  spatialMode ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Radius slider — only shown when active */}
          {spatialMode && (
            <div className="flex flex-col gap-1">
              <div className="flex justify-between text-[10px] text-gray-400">
                <span>Radius</span>
                <span className="font-mono text-violet-300 font-semibold">{radiusKm} km</span>
              </div>
              <input
                type="range"
                min={50}
                max={500}
                step={10}
                value={radiusKm}
                onChange={(e) => onRadiusChange(Number(e.target.value))}
                className="w-full accent-violet-500 cursor-pointer"
              />
              <div className="flex justify-between text-[10px] text-gray-600">
                <span>50 km</span>
                <span>500 km</span>
              </div>
            </div>
          )}

          {/* Circle info */}
          {spatialMode && spatialCenter && (
            <div className="text-[10px] text-gray-400 bg-gray-800 rounded px-2 py-1.5 flex flex-col gap-0.5">
              <p>
                Centre:{' '}
                <span className="font-mono text-gray-200">
                  {spatialCenter.lat.toFixed(3)}, {spatialCenter.lng.toFixed(3)}
                </span>
              </p>
              <p>
                Events in circle:{' '}
                <span className="font-mono text-violet-300 font-semibold">{spatialCount}</span>
              </p>
            </div>
          )}

          {/* Spatial analysis results */}
          {spatialMode && spatialLoading && (
            <p className="text-xs text-violet-400 animate-pulse">Analysing selection…</p>
          )}

          {spatialMode && spatialAnalysis && !spatialLoading && (
            <div className="flex flex-col gap-2">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-violet-300">
                Local Results
              </p>

              {/* b-value hero — compact */}
              <div className="bg-gray-800 rounded p-2 flex items-center justify-between">
                <span className="text-[10px] text-gray-500 uppercase tracking-widest">b-value</span>
                <span className="text-2xl font-black text-white tabular-nums">
                  {spatialAnalysis.b_value}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <StatCard label="Mc"     value={spatialAnalysis.mc}          unit="mag"  color="text-amber-300" small />
                <StatCard label="D₂"     value={spatialAnalysis.d2}          unit="dim"  color="text-emerald-300" small />
                <StatCard label="Events" value={spatialAnalysis.event_count} unit="≥ Mc" color="text-sky-300" small />
              </div>

              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full shrink-0 ${spatialHazard.dot}`} />
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wide ${spatialHazard.badge}`}>
                  {spatialAnalysis.hazard_classification}
                </span>
              </div>
            </div>
          )}

          {spatialMode && !spatialCenter && (
            <p className="text-[10px] text-gray-500 italic">Click anywhere on the map to place a circle</p>
          )}
        </div>
      )}

      {/* ── Global Analyse button ── */}
      {results.length > 0 && (
        <button
          onClick={onAnalyze}
          disabled={loading}
          className="bg-violet-600 hover:bg-violet-500 disabled:opacity-50 rounded py-1.5 text-sm font-semibold transition-colors cursor-pointer"
        >
          {loading ? 'Analysing…' : `Analyse All ${results.length} Events`}
        </button>
      )}

      {/* ── Global analysis results ── */}
      {analysis && (
        <div className="flex flex-col gap-3">
          <SectionLabel>Global Analysis</SectionLabel>

          <div className="bg-gray-800 rounded-lg p-3 flex flex-col items-center">
            <span className="text-xs text-gray-400 uppercase tracking-widest mb-0.5">b-value</span>
            <span className="text-4xl font-black text-white tabular-nums leading-none">
              {analysis.b_value}
            </span>
            <span className="text-[10px] text-gray-500 mt-1">Gutenberg–Richter</span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <StatCard label="Mc"     value={analysis.mc}          unit="magnitude"  color="text-amber-300" />
            <StatCard label="D₂"     value={analysis.d2}          unit="fractal dim." color="text-emerald-300" />
            <StatCard label="Events" value={analysis.event_count} unit="≥ Mc"       color="text-sky-300" />
            {analysis.d2_b_relationship && (
              <div className="col-span-2 bg-gray-800 rounded p-2 text-center">
                <p className="text-[10px] text-gray-500 uppercase tracking-widest mb-0.5">Fit</p>
                <p className="font-mono text-xs text-emerald-300">{analysis.d2_b_relationship}</p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${globalHazard.dot}`} />
            <span className={`px-3 py-1 rounded-full text-xs font-bold tracking-wide ${globalHazard.badge}`}>
              {analysis.hazard_classification}
            </span>
          </div>
        </div>
      )}
      {/* ── Spatial window history + download ── */}
      {spatialHistory && spatialHistory.length > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <SectionLabel>Window History ({spatialHistory.length})</SectionLabel>
            <button
              type="button"
              onClick={onDownload}
              className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-600 text-white text-[10px] font-semibold px-2.5 py-1 rounded transition-colors cursor-pointer"
              title="Download all spatial windows as CSV"
            >
              {/* Download icon */}
              <svg xmlns="http://www.w3.org/2000/svg" className="w-3 h-3" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm3.293-7.707a1 1 0 011.414 0L9 10.586V3a1 1 0 112 0v7.586l1.293-1.293a1 1 0 111.414 1.414l-3 3a1 1 0 01-1.414 0l-3-3a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
              Download CSV
            </button>
          </div>

          {/* Scrollable history table */}
          <div className="overflow-x-auto rounded border border-gray-700">
            <table className="w-full text-[10px] text-gray-300 border-collapse">
              <thead>
                <tr className="bg-gray-800 text-gray-400 uppercase tracking-wider">
                  <th className="px-1.5 py-1 text-left font-semibold">Lat</th>
                  <th className="px-1.5 py-1 text-left font-semibold">Lon</th>
                  <th className="px-1.5 py-1 text-right font-semibold">r km</th>
                  <th className="px-1.5 py-1 text-right font-semibold">b</th>
                  <th className="px-1.5 py-1 text-right font-semibold">D₂</th>
                  <th className="px-1.5 py-1 text-right font-semibold">N</th>
                  <th className="px-1.5 py-1 text-center font-semibold">Zone</th>
                </tr>
              </thead>
              <tbody>
                {spatialHistory.map((row, i) => {
                  const hazardColor =
                    row.hazard_zone === 'High Hazard Zone'     ? 'text-red-400' :
                    row.hazard_zone === 'Moderate Hazard Zone' ? 'text-orange-400' :
                                                                  'text-green-400'
                  return (
                    <tr
                      key={i}
                      className={`border-t border-gray-700 ${i % 2 === 0 ? 'bg-gray-900' : 'bg-gray-800/60'}`}
                    >
                      <td className="px-1.5 py-1 font-mono">{row.latitude.toFixed(2)}</td>
                      <td className="px-1.5 py-1 font-mono">{row.longitude.toFixed(2)}</td>
                      <td className="px-1.5 py-1 font-mono text-right">{row.radius_km}</td>
                      <td className="px-1.5 py-1 font-mono text-right text-amber-300">{row.b_value}</td>
                      <td className="px-1.5 py-1 font-mono text-right text-emerald-300">{row.d2}</td>
                      <td className="px-1.5 py-1 font-mono text-right text-sky-300">{row.n_events}</td>
                      <td className={`px-1.5 py-1 text-center font-semibold ${hazardColor}`}>
                        {row.hazard_zone === 'High Hazard Zone' ? 'High' :
                         row.hazard_zone === 'Moderate Hazard Zone' ? 'Mod' : 'Low'}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </aside>
  )
}

/* ── Reusable primitives ── */

function SectionLabel({ children }) {
  return <p className="text-xs font-semibold uppercase text-gray-400 tracking-widest">{children}</p>
}

function StatCard({ label, value, unit, color, small = false }) {
  return (
    <div className="bg-gray-800 rounded p-2 flex flex-col items-center">
      <span className={`text-gray-500 uppercase tracking-widest ${small ? 'text-[9px]' : 'text-[10px]'}`}>{label}</span>
      <span className={`font-bold tabular-nums ${color} ${small ? 'text-base' : 'text-xl'}`}>{value}</span>
      <span className={`text-gray-600 ${small ? 'text-[9px]' : 'text-[10px]'}`}>{unit}</span>
    </div>
  )
}

function NumberField({ label, name, value, onChange, min, max, step, placeholder, error }) {
  return (
    <label className="flex flex-col gap-0.5 text-xs">
      <span className="text-gray-400">{label}</span>
      <input
        type="number"
        name={name}
        value={value}
        onChange={onChange}
        min={min}
        max={max}
        step={step}
        placeholder={placeholder}
        className={`bg-gray-800 border rounded px-2 py-1 text-sm focus:outline-none focus:border-emerald-500 ${error ? 'border-red-500' : 'border-gray-600'}`}
      />
      {error && <span className="text-red-400 text-[10px]">{error}</span>}
    </label>
  )
}

function DateField({ label, name, value, onChange, error }) {
  return (
    <label className="flex flex-col gap-0.5 text-xs">
      <span className="text-gray-400">{label}</span>
      <input
        type="date"
        name={name}
        value={value}
        onChange={onChange}
        className={`bg-gray-800 border rounded px-2 py-1 text-sm focus:outline-none focus:border-emerald-500 ${error ? 'border-red-500' : 'border-gray-600'}`}
      />
      {error && <span className="text-red-400 text-[10px]">{error}</span>}
    </label>
  )
}

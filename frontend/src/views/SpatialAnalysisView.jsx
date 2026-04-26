import { useState, useCallback } from 'react'
import Sidebar from '../components/Sidebar'
import EarthquakeMap from '../components/EarthquakeMap'
import MagnitudeChart from '../components/MagnitudeChart'
import CorrelationChart from '../components/CorrelationChart'
import { analyzeEvents, fetchCatalog, fetchCatalogRiseq, uploadCsv } from '../api'
import { eventsWithinRadius } from '../utils/haversine'
import { downloadCsv, SPATIAL_CSV_COLUMNS } from '../utils/exportCsv'

export default function SpatialAnalysisView({ events, onFetch, onUpload, loading, error }) {
  const [analysis, setAnalysis]           = useState(null)

  // ── Spatial analysis state ──
  const [spatialMode, setSpatialMode]         = useState(false)
  const [radiusKm, setRadiusKm]               = useState(150)
  const [spatialCenter, setSpatialCenter]     = useState(null)
  const [spatialEvents, setSpatialEvents]     = useState([])
  const [spatialAnalysis, setSpatialAnalysis] = useState(null)
  const [spatialLoading, setSpatialLoading]   = useState(false)
  const [spatialHistory, setSpatialHistory]   = useState([])

  /* ── Global analyse ── */
  async function handleAnalyze() {
    if (!events.length) return
    try {
      const inputs = events
        .filter((e) => e.magnitude != null)
        .map((e) => ({ latitude: e.latitude, longitude: e.longitude, magnitude: e.magnitude }))
      const result = await analyzeEvents(inputs)
      setAnalysis(result)
    } catch (err) {
      // surface via parent error if needed — for now swallow silently
      console.error(err)
    }
  }

  /* ── Spatial: toggle mode ── */
  function handleToggleSpatial() {
    setSpatialMode((m) => {
      if (m) {
        setSpatialCenter(null)
        setSpatialEvents([])
        setSpatialAnalysis(null)
      }
      return !m
    })
  }

  /* ── Spatial: radius slider ── */
  function handleRadiusChange(newRadius) {
    setRadiusKm(newRadius)
    if (spatialCenter) {
      const inside = eventsWithinRadius(events, spatialCenter.lat, spatialCenter.lng, newRadius)
      setSpatialEvents(inside)
      runSpatialAnalysis(inside, spatialCenter, newRadius)
    }
  }

  /* ── Spatial: map click ── */
  const handleCircleChange = useCallback((center, inside) => {
    setSpatialCenter(center)
    setSpatialEvents(inside)
    runSpatialAnalysis(inside, center, radiusKm)
  }, [radiusKm]) // eslint-disable-line react-hooks/exhaustive-deps

  /* ── Spatial: call /analyze ── */
  async function runSpatialAnalysis(inside, center, radius) {
    const inputs = inside
      .filter((e) => e.magnitude != null)
      .map((e) => ({ latitude: e.latitude, longitude: e.longitude, magnitude: e.magnitude }))

    if (inputs.length < 3) { setSpatialAnalysis(null); return }

    setSpatialLoading(true)
    try {
      const result = await analyzeEvents(inputs)
      setSpatialAnalysis(result)

      setSpatialHistory((prev) => {
        const key = `${center.lat.toFixed(4)},${center.lng.toFixed(4)},${radius}`
        const filtered = prev.filter(
          (r) => `${r.latitude},${r.longitude},${r.radius_km}` !== key
        )
        return [
          ...filtered,
          {
            latitude:    parseFloat(center.lat.toFixed(5)),
            longitude:   parseFloat(center.lng.toFixed(5)),
            radius_km:   radius,
            b_value:     result.b_value,
            d2:          result.d2,
            hazard_zone: result.hazard_classification,
            n_events:    result.event_count,
          },
        ]
      })
    } catch {
      setSpatialAnalysis(null)
    } finally {
      setSpatialLoading(false)
    }
  }

  /* ── Download CSV ── */
  function handleDownload() {
    downloadCsv(
      spatialHistory,
      SPATIAL_CSV_COLUMNS,
      `spatial_analysis_${new Date().toISOString().slice(0, 10)}.csv`
    )
  }

  const activeAnalysis = spatialMode && spatialCenter ? spatialAnalysis : analysis
  const activeEvents   = spatialMode && spatialCenter ? spatialEvents   : events

  return (
    <div className="flex flex-1 overflow-hidden min-h-0">
      {/* Left sidebar */}
      <Sidebar
        onFetch={onFetch}
        onUpload={onUpload}
        onAnalyze={handleAnalyze}
        loading={loading}
        results={events}
        analysis={analysis}
        spatialMode={spatialMode}
        onToggleSpatial={handleToggleSpatial}
        radiusKm={radiusKm}
        onRadiusChange={handleRadiusChange}
        spatialCenter={spatialCenter}
        spatialCount={spatialEvents.length}
        spatialAnalysis={spatialAnalysis}
        spatialLoading={spatialLoading}
        spatialHistory={spatialHistory}
        onDownload={handleDownload}
      />

      {/* Right main area */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {error && (
          <div className="bg-red-900 text-red-200 text-sm px-4 py-2 shrink-0">
            ⚠ {typeof error === 'string' ? error : JSON.stringify(error)}
          </div>
        )}

        <div className="flex-1 min-h-0">
          <EarthquakeMap
            events={events}
            spatialMode={spatialMode}
            radiusKm={radiusKm}
            spatialCenter={spatialCenter}
            onCircleChange={handleCircleChange}
          />
        </div>

        <div className="h-[300px] shrink-0 flex border-t border-gray-700">
          <div className="flex-1 min-w-0 border-r border-gray-700">
            <MagnitudeChart events={activeEvents} analysis={activeAnalysis} />
          </div>
          <div className="flex-1 min-w-0">
            <CorrelationChart
              correlationIntegral={activeAnalysis?.correlation_integral ?? null}
              d2={activeAnalysis?.d2 ?? null}
            />
          </div>
        </div>
      </main>
    </div>
  )
}

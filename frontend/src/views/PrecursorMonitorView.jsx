import { useState, useCallback, useMemo } from 'react'
import PrecursorMonitor from '../components/PrecursorMonitor'
import ValidationMode from '../components/ValidationMode'
import D2TimeseriesChart from '../components/D2TimeseriesChart'
import BValueTimeseriesChart from '../components/BValueTimeseriesChart'
import AnomalyDetectionSummary from '../components/AnomalyDetectionSummary'
import { fetchCatalog, fetchTimeseries } from '../api'
import { detectAnomalies, getD2AnomalyDates, getBValueAnomalyDates } from '../utils/anomalyDetection'

export default function PrecursorMonitorView({ events, onFetch }) {
  const [timeseriesResult, setTimeseriesResult] = useState(null)
  const [xRange, setXRange]                     = useState(null)
  const [validationLoading, setValidationLoading] = useState(false)
  const [validationError, setValidationError]     = useState(null)
  const [lastPresetParams, setLastPresetParams]   = useState(null)

  function handleResult(result) {
    setTimeseriesResult(result)
    setXRange(null)
  }

  const handleRelayout = useCallback((eventData) => {
    if (eventData['xaxis.autorange'] === true) {
      setXRange(null)
    } else if (eventData['xaxis.range[0]'] !== undefined) {
      setXRange([eventData['xaxis.range[0]'], eventData['xaxis.range[1]']])
    }
  }, [])

  // Called when user clicks an anomaly card — zoom both charts to that window
  function handleFocusAnomaly(range) {
    setXRange(range)
    // Scroll the charts into view so the user sees the zoom happen
    document.getElementById('timeseries-charts')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const anomalyWindows = useMemo(() => {
    if (!timeseriesResult) return { d2: [], b: [] }
    return {
      d2: getD2AnomalyDates(timeseriesResult.windows),
      b:  getBValueAnomalyDates(timeseriesResult.windows),
    }
  }, [timeseriesResult])

  async function handleLoadAndAnalyze(catalogParams, timeseriesParams) {
    setValidationLoading(true)
    setValidationError(null)
    setTimeseriesResult(null)
    setXRange(null)

    try {
      const catalog = await fetchCatalog(catalogParams)
      await onFetch(catalogParams)

      const inputs = catalog
        .filter((e) => e.magnitude != null && e.time != null)
        .map((e) => ({
          latitude:  e.latitude,
          longitude: e.longitude,
          magnitude: e.magnitude,
          time:      e.time,
        }))

      if (inputs.length < 30) {
        setValidationError(
          `Only ${inputs.length} events with valid magnitude and time found. ` +
          'Need at least 30 to run the analysis.'
        )
        return
      }

      const result = await fetchTimeseries(inputs, timeseriesParams)
      setTimeseriesResult(result)
      setLastPresetParams(timeseriesParams)   // sync inputs in PrecursorMonitor
    } catch (err) {
      setValidationError(err.response?.data?.detail ?? err.message)
    } finally {
      setValidationLoading(false)
    }
  }

  return (
    // Outer wrapper: fills the tab area and scrolls vertically
    <div className="flex-1 overflow-y-auto bg-gray-950">

      {/* Controls — sticky so they stay visible while scrolling */}
      <div className="sticky top-0 z-10 bg-gray-900 border-b border-gray-700">
        <PrecursorMonitor events={events} onResult={handleResult} externalParams={lastPresetParams} />
        <div className="px-4 pb-4">
          <ValidationMode
            onLoadAndAnalyze={handleLoadAndAnalyze}
            loading={validationLoading}
          />
          {validationError && (
            <p className="mt-2 text-sm text-red-400 bg-red-950/50 rounded px-3 py-2">
              ⚠ {validationError}
            </p>
          )}
        </div>
      </div>

      {/* Content — grows naturally; charts have explicit heights so Plotly renders correctly */}
      {!timeseriesResult && (
        <div className="flex items-center justify-center py-24 text-gray-500">
          <div className="text-center flex flex-col items-center gap-3">
            <span className="text-5xl">📈</span>
            <p className="text-lg font-semibold text-gray-400">Precursor Monitor</p>
            <p className="text-sm max-w-xs text-gray-500">
              Use the controls above to run a time-series analysis, or select a
              historical event in{' '}
              <span className="text-amber-400 font-medium">Validation Mode</span>{' '}
              to load and analyse automatically.
            </p>
          </div>
        </div>
      )}

      {timeseriesResult && (
        <div className="flex flex-col">

          {/* Summary row */}
          <div className="flex gap-4 text-sm text-gray-400 px-6 pt-4 pb-2">
            <span>
              <span className="text-white font-semibold">{timeseriesResult.windows.length}</span>{' '}
              windows computed
            </span>
            <span>·</span>
            <span>
              <span className="text-orange-400 font-semibold">{timeseriesResult.mainshocks.length}</span>{' '}
              mainshock{timeseriesResult.mainshocks.length !== 1 ? 's' : ''} identified
            </span>
            {xRange && (
              <>
                <span>·</span>
                <button
                  onClick={() => setXRange(null)}
                  className="text-violet-400 hover:text-violet-300 text-xs cursor-pointer"
                >
                  Reset zoom
                </button>
              </>
            )}
          </div>

          {/* Charts — side by side, explicit height so Plotly has a real pixel size */}
          <div id="timeseries-charts" className="grid grid-cols-2 gap-0 px-2 pb-2" style={{ height: '420px' }}>
            <div className="border-r border-gray-700 h-full">
              <D2TimeseriesChart
                windows={timeseriesResult.windows}
                mainshocks={timeseriesResult.mainshocks}
                xRange={xRange}
                onRelayout={handleRelayout}
                anomalyDates={anomalyWindows.d2}
              />
            </div>
            <div className="h-full">
              <BValueTimeseriesChart
                windows={timeseriesResult.windows}
                mainshocks={timeseriesResult.mainshocks}
                xRange={xRange}
                onRelayout={handleRelayout}
                anomalyDates={anomalyWindows.b}
              />
            </div>
          </div>

          {/* Anomaly detection — full height, no scroll cap */}
          <AnomalyDetectionSummary
            windows={timeseriesResult.windows}
            mainshocks={timeseriesResult.mainshocks}
            onFocusAnomaly={handleFocusAnomaly}
          />

        </div>
      )}
    </div>
  )
}

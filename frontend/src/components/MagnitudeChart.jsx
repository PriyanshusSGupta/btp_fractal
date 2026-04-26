import Plotly from 'react-plotly.js'
const Plot = Plotly.default ?? Plotly
import { useMemo } from 'react'

const BIN_WIDTH = 0.1

/**
 * Gutenberg-Richter plot:
 *   x = magnitude bins
 *   y = log10(cumulative count of events with magnitude >= x)
 *
 * Fitted line: log10(N) = a - b*M  →  y = (a - b*Mc) - b*(x - Mc)
 * where a is derived from the observed cumulative count at Mc.
 */
export default function MagnitudeChart({ events, analysis }) {
  const { magBins, logCumCount } = useMemo(() => {
    if (!events.length) return { magBins: [], logCumCount: [] }

    const mags = events
      .map((e) => e.magnitude)
      .filter((m) => m != null)
      .sort((a, b) => a - b)

    if (!mags.length) return { magBins: [], logCumCount: [] }

    const minBin = Math.floor(mags[0] / BIN_WIDTH) * BIN_WIDTH
    const maxBin = Math.ceil(mags[mags.length - 1] / BIN_WIDTH) * BIN_WIDTH
    const bins = []
    for (let m = minBin; m <= maxBin + 1e-9; m = Math.round((m + BIN_WIDTH) * 10) / 10) {
      bins.push(parseFloat(m.toFixed(1)))
    }

    const total = mags.length
    const logCum = bins.map((bin) => {
      const count = mags.filter((m) => m >= bin).length
      return count > 0 ? Math.log10(count) : null
    })

    return { magBins: bins, logCumCount: logCum }
  }, [events])

  // Fitted G-R line: log10(N) = a - b*M
  // a = log10(N_at_Mc) + b*Mc
  const fitLine = useMemo(() => {
    if (!analysis || magBins.length === 0) return null
    const { mc, b_value, event_count } = analysis
    if (event_count <= 0) return null

    const a = Math.log10(event_count) + b_value * mc
    const xFit = magBins.filter((m) => m >= mc)
    const yFit = xFit.map((m) => a - b_value * m)
    return { xFit, yFit }
  }, [analysis, magBins])

  const hasData = magBins.length > 0

  const traces = []

  // Observed cumulative counts
  if (hasData) {
    traces.push({
      type: 'scatter',
      mode: 'markers',
      x: magBins,
      y: logCumCount,
      marker: { color: '#818cf8', size: 5 },
      name: 'Observed',
    })
  }

  // Fitted G-R line
  if (fitLine) {
    traces.push({
      type: 'scatter',
      mode: 'lines',
      x: fitLine.xFit,
      y: fitLine.yFit,
      line: { color: '#f97316', width: 2 },
      name: `Fit (b = ${analysis.b_value})`,
    })
  }

  const shapes = analysis?.mc != null ? [{
    type: 'line',
    x0: analysis.mc, x1: analysis.mc,
    y0: 0, y1: 1, yref: 'paper',
    line: { color: '#facc15', width: 1.5, dash: 'dot' },
  }] : []

  const annotations = analysis ? [
    {
      x: analysis.mc,
      y: 0.97,
      yref: 'paper',
      text: `Mc = ${analysis.mc}`,
      showarrow: false,
      font: { color: '#facc15', size: 10 },
      xanchor: 'left',
      bgcolor: 'rgba(0,0,0,0.4)',
    },
    {
      x: 0.98, y: 0.97,
      xref: 'paper', yref: 'paper',
      text: `b = ${analysis.b_value}`,
      showarrow: false,
      font: { color: '#f97316', size: 11, family: 'monospace' },
      xanchor: 'right',
      bgcolor: 'rgba(0,0,0,0.4)',
    },
  ] : []

  return (
    <Plot
      data={traces}
      layout={{
        title: { text: 'Gutenberg–Richter', font: { color: '#e5e7eb', size: 13 } },
        paper_bgcolor: '#111827',
        plot_bgcolor: '#1f2937',
        font: { color: '#9ca3af' },
        xaxis: { title: 'Magnitude (M)', gridcolor: '#374151', zeroline: false },
        yaxis: { title: 'log₁₀ N (≥ M)', gridcolor: '#374151', zeroline: false },
        legend: { font: { size: 10, color: '#9ca3af' }, bgcolor: 'rgba(0,0,0,0)' },
        shapes,
        annotations,
        margin: { t: 36, r: 16, b: 46, l: 52 },
      }}
      config={{ responsive: true, displayModeBar: false }}
      style={{ width: '100%', height: '100%' }}
      useResizeHandler
    />
  )
}

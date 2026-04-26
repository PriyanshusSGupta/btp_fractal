import Plotly from 'react-plotly.js'
const Plot = Plotly.default ?? Plotly
import { useMemo } from 'react'
import {
  toMainshockDates,
  mainshockShapes,
  mainshockAnnotations,
} from '../utils/mainshockOverlays'

const HAZARD_THRESHOLD = 1.4

export default function D2TimeseriesChart({ windows, mainshocks, xRange, onRelayout, anomalyDates = [] }) {
  const mainshockDates = useMemo(() => toMainshockDates(mainshocks), [mainshocks])

  const dates        = windows.map((w) => w.window_center_date)
  const d2s          = windows.map((w) => w.d2)
  const rollingMeans = windows.map((w) => w.d2_rolling_mean ?? null)
  const rollingStds  = windows.map((w) => w.d2_rolling_std  ?? null)

  // 1-sigma lower band: mean - std
  const lowerBand = windows.map((w) =>
    w.d2_rolling_mean != null && w.d2_rolling_std != null
      ? parseFloat((w.d2_rolling_mean - w.d2_rolling_std).toFixed(4))
      : null
  )

  // Anomaly overlay points
  const anomalyPoints = useMemo(() => {
    const set = new Set(anomalyDates)
    const x = [], y = []
    for (let i = 0; i < dates.length; i++) {
      if (set.has(dates[i])) { x.push(dates[i]); y.push(d2s[i]) }
    }
    return { x, y }
  }, [dates, d2s, anomalyDates])

  const shapes = [
    ...mainshockShapes(mainshockDates),
    // Absolute hazard threshold — kept as secondary reference
    {
      type: 'line',
      x0: 0, x1: 1, xref: 'paper',
      y0: HAZARD_THRESHOLD, y1: HAZARD_THRESHOLD,
      line: { color: '#f97316', width: 1.5, dash: 'dot' },
    },
  ]

  const annotations = [
    ...mainshockAnnotations(mainshockDates),
    {
      x: 1, xref: 'paper',
      y: HAZARD_THRESHOLD,
      text: 'Abs. threshold',
      showarrow: false,
      font: { color: '#f97316', size: 9 },
      xanchor: 'right',
      yanchor: 'bottom',
      bgcolor: 'rgba(0,0,0,0.5)',
      borderpad: 2,
    },
  ]

  const xaxis = {
    title: 'Window Centre Date',
    gridcolor: '#374151',
    zeroline: false,
    tickangle: -30,
    ...(xRange ? { range: xRange } : {}),
  }

  const allY = [...d2s, HAZARD_THRESHOLD, ...lowerBand.filter(Boolean)]

  return (
    <Plot
      data={[
        // Main D2 line
        {
          type: 'scatter',
          mode: 'lines+markers',
          x: dates,
          y: d2s,
          line:   { color: '#2dd4bf', width: 2 },
          marker: { color: '#2dd4bf', size: 5 },
          name: 'D₂',
          hovertemplate: '<b>%{x}</b><br>D₂ = %{y:.4f}<extra></extra>',
        },
        // Rolling mean — white dashed line
        {
          type: 'scatter',
          mode: 'lines',
          x: dates,
          y: rollingMeans,
          line: { color: '#ffffff', width: 1.5, dash: 'dash' },
          name: 'Rolling mean',
          hovertemplate: '<b>%{x}</b><br>Mean = %{y:.4f}<extra></extra>',
        },
        // 1-sigma lower band — faint white dotted line
        {
          type: 'scatter',
          mode: 'lines',
          x: dates,
          y: lowerBand,
          line: { color: 'rgba(255,255,255,0.35)', width: 1, dash: 'dot' },
          name: 'Mean − 1σ',
          hovertemplate: '<b>%{x}</b><br>Mean−1σ = %{y:.4f}<extra></extra>',
        },
        // Anomaly markers — hollow white squares
        ...(anomalyPoints.x.length > 0 ? [{
          type: 'scatter',
          mode: 'markers',
          x: anomalyPoints.x,
          y: anomalyPoints.y,
          marker: {
            symbol: 'square',
            size: 10,
            color: 'rgba(0,0,0,0)',
            line: { color: '#ffffff', width: 2 },
          },
          name: 'Anomaly',
          hovertemplate: '<b>%{x}</b><br>D₂ = %{y:.4f} ⚠ anomaly<extra></extra>',
        }] : []),
      ]}
      layout={{
        title: { text: 'Fractal Dimension D₂ Over Time', font: { color: '#e5e7eb', size: 14 } },
        paper_bgcolor: '#111827',
        plot_bgcolor:  '#1f2937',
        font:   { color: '#9ca3af' },
        xaxis,
        yaxis: {
          title: 'D₂',
          gridcolor: '#374151',
          zeroline: false,
          range: [
            Math.max(0, Math.min(...allY) - 0.2),
            Math.max(...allY) + 0.3,
          ],
        },
        shapes,
        annotations,
        legend:    { font: { size: 11, color: '#9ca3af' }, bgcolor: 'rgba(0,0,0,0)' },
        margin:    { t: 44, r: 24, b: 36, l: 60 },
        hovermode: 'x unified',
      }}
      config={{ responsive: true, displayModeBar: true, displaylogo: false,
                modeBarButtonsToRemove: ['lasso2d', 'select2d'] }}
      style={{ width: '100%', height: '100%' }}
      useResizeHandler
      onRelayout={onRelayout}
    />
  )
}

import Plotly from 'react-plotly.js'
const Plot = Plotly.default ?? Plotly
import { useMemo } from 'react'

// Scaling regime used in the backend OLS fit
const SCALING_LOW_KM  = 1.0
const SCALING_HIGH_KM = 500.0

export default function CorrelationChart({ correlationIntegral, d2 }) {
  if (!correlationIntegral) {
    return (
      <div className="w-full h-full flex items-center justify-center text-gray-500 text-sm">
        Run analysis to see the correlation integral
      </div>
    )
  }

  const { r_km, C_r } = correlationIntegral

  // Build log-log arrays, filtering out C(r) = 0
  const { logR, logC } = useMemo(() => {
    const lr = [], lc = []
    for (let i = 0; i < r_km.length; i++) {
      if (C_r[i] > 0) {
        lr.push(Math.log10(r_km[i]))
        lc.push(Math.log10(C_r[i]))
      }
    }
    return { logR: lr, logC: lc }
  }, [r_km, C_r])

  // Fitted line over the scaling regime: log C = D2 * log r + intercept
  // Derive intercept from OLS mean point within the scaling regime
  const fitLine = useMemo(() => {
    if (d2 == null || !logR.length) return null

    const inRegime = logR
      .map((lr, i) => ({ lr, lc: logC[i] }))
      .filter(({ lr }) => {
        const r = 10 ** lr
        return r >= SCALING_LOW_KM && r <= SCALING_HIGH_KM
      })

    if (inRegime.length < 2) return null

    const meanLr = inRegime.reduce((s, p) => s + p.lr, 0) / inRegime.length
    const meanLc = inRegime.reduce((s, p) => s + p.lc, 0) / inRegime.length
    const intercept = meanLc - d2 * meanLr

    const xFit = inRegime.map((p) => p.lr)
    const yFit = xFit.map((x) => d2 * x + intercept)
    return { xFit, yFit }
  }, [d2, logR, logC])

  const traces = [
    {
      type: 'scatter',
      mode: 'lines+markers',
      x: logR,
      y: logC,
      marker: { color: '#34d399', size: 4 },
      line: { color: '#34d399', width: 1.5 },
      name: 'log C(r)',
    },
  ]

  if (fitLine) {
    traces.push({
      type: 'scatter',
      mode: 'lines',
      x: fitLine.xFit,
      y: fitLine.yFit,
      line: { color: '#f97316', width: 2, dash: 'dash' },
      name: `Fit (D₂ = ${d2})`,
    })
  }

  // Vertical markers for the scaling regime boundaries
  const shapes = [
    {
      type: 'line',
      x0: Math.log10(SCALING_LOW_KM),  x1: Math.log10(SCALING_LOW_KM),
      y0: 0, y1: 1, yref: 'paper',
      line: { color: '#6b7280', width: 1, dash: 'dot' },
    },
    {
      type: 'line',
      x0: Math.log10(SCALING_HIGH_KM), x1: Math.log10(SCALING_HIGH_KM),
      y0: 0, y1: 1, yref: 'paper',
      line: { color: '#6b7280', width: 1, dash: 'dot' },
    },
  ]

  const annotations = d2 != null ? [{
    x: 0.98, y: 0.97,
    xref: 'paper', yref: 'paper',
    text: `D₂ = ${d2}`,
    showarrow: false,
    font: { color: '#f97316', size: 11, family: 'monospace' },
    xanchor: 'right',
    bgcolor: 'rgba(0,0,0,0.4)',
  }] : []

  return (
    <Plot
      data={traces}
      layout={{
        title: { text: 'Correlation Integral', font: { color: '#e5e7eb', size: 13 } },
        paper_bgcolor: '#111827',
        plot_bgcolor: '#1f2937',
        font: { color: '#9ca3af' },
        xaxis: { title: 'log₁₀ r (km)', gridcolor: '#374151', zeroline: false },
        yaxis: { title: 'log₁₀ C(r)',   gridcolor: '#374151', zeroline: false },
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

/**
 * Build Plotly shapes and annotations for mainshock vertical markers.
 * Shared by D2TimeseriesChart and BValueTimeseriesChart.
 *
 * @param {Array<{ date: string, magnitude: number }>} mainshockDates
 * @param {{ color?: string, labelColor?: string }} opts
 */
export function mainshockShapes(mainshockDates, { color = '#ef4444' } = {}) {
  return mainshockDates.map(({ date }) => ({
    type: 'line',
    x0: date, x1: date,
    y0: 0,    y1: 1,
    yref: 'paper',
    line: { color, width: 1.5, dash: 'dash' },
  }))
}

export function mainshockAnnotations(mainshockDates, { color = '#ef4444' } = {}) {
  return mainshockDates.map(({ date, magnitude }, i) => ({
    x: date,
    y: 1,
    yref: 'paper',
    text: `M${magnitude.toFixed(1)}`,
    showarrow: false,
    font: { color, size: 10, family: 'monospace' },
    xanchor: 'left',
    yanchor: 'top',
    yshift: -(i % 3) * 14,   // stagger to avoid overlap
    bgcolor: 'rgba(0,0,0,0.5)',
    borderpad: 2,
  }))
}

/**
 * Convert mainshock objects (with ms `time`) to { date, magnitude } pairs.
 */
export function toMainshockDates(mainshocks) {
  return mainshocks.map((m) => ({
    date: new Date(m.time).toISOString().slice(0, 10),
    magnitude: m.magnitude,
  }))
}

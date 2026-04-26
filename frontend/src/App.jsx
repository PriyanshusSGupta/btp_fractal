import { useState } from 'react'
import SpatialAnalysisView from './views/SpatialAnalysisView'
import PrecursorMonitorView from './views/PrecursorMonitorView'
import FaultFractalView from './views/FaultFractalView'
import { fetchCatalog, fetchCatalogRiseq, uploadCsv } from './api'

const TABS = [
  { id: 'spatial',   label: 'Spatial Analysis',   icon: '🗺️' },
  { id: 'precursor', label: 'Precursor Monitor',   icon: '📈' },
  { id: 'fault',     label: 'Fault Fractal',       icon: '🪨' },
]

export default function App() {
  const [activeTab, setActiveTab] = useState('spatial')

  // Shared catalog — both views read from the same loaded events
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  async function handleFetch(params) {
    setLoading(true)
    setError(null)
    try {
      // Route to the correct API based on the _source flag set by the Sidebar
      const { _source, ...rest } = params
      const data = _source === 'riseq'
        ? await fetchCatalogRiseq(rest)
        : await fetchCatalog(rest)
      setEvents(data)
    } catch (err) {
      setError(err.response?.data?.detail ?? err.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleUpload(file) {
    setLoading(true)
    setError(null)
    try {
      const data = await uploadCsv(file)
      setEvents(data)
    } catch (err) {
      setError(err.response?.data?.detail ?? err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-gray-950 text-gray-100">

      {/* ── Tab bar ── */}
      <nav className="shrink-0 flex items-end gap-0 border-b border-gray-700 bg-gray-900 px-4 pt-2">
        {TABS.map((tab) => {
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`
                flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-t
                border border-b-0 transition-colors cursor-pointer select-none
                ${active
                  ? 'bg-gray-950 border-gray-700 text-white'
                  : 'bg-gray-800 border-transparent text-gray-400 hover:text-gray-200 hover:bg-gray-700'}
              `}
            >
              <span>{tab.icon}</span>
              {tab.label}
            </button>
          )
        })}
      </nav>

      {/* ── Tab content ── */}
      <div className="flex-1 flex overflow-hidden min-h-0">
        {activeTab === 'spatial' && (
          <SpatialAnalysisView
            events={events}
            onFetch={handleFetch}
            onUpload={handleUpload}
            loading={loading}
            error={error}
          />
        )}
        {activeTab === 'precursor' && (
          <PrecursorMonitorView events={events} onFetch={handleFetch} />
        )}
        {activeTab === 'fault' && (
          <FaultFractalView />
        )}
      </div>

    </div>
  )
}

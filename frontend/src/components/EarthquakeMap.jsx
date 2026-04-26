import { useEffect, useRef, useState, useCallback } from 'react'
import { MapContainer, TileLayer, CircleMarker, Circle, Popup, useMap, useMapEvents } from 'react-leaflet'
import { eventsWithinRadius } from '../utils/haversine'

/* ── Colour + size by magnitude ── */
function markerStyle(magnitude, highlighted) {
  const mag = magnitude ?? 0
  const radius = Math.max(4, mag * 2.8)
  let color
  if (mag >= 5)      color = '#ef4444'
  else if (mag >= 4) color = '#f97316'
  else               color = '#22c55e'
  return {
    radius,
    color:       highlighted ? '#ffffff' : color,
    fillColor:   highlighted ? '#ffffff' : color,
    fillOpacity: highlighted ? 0.9 : 0.55,
    weight:      highlighted ? 2 : 1,
  }
}

/* ── Fly to bounding box when events change ── */
function FlyToBounds({ events }) {
  const map = useMap()
  const prevCount = useRef(0)
  useEffect(() => {
    if (!events.length || events.length === prevCount.current) return
    prevCount.current = events.length
    const lats = events.map((e) => e.latitude)
    const lons = events.map((e) => e.longitude)
    map.flyToBounds(
      [[Math.min(...lats) - 0.5, Math.min(...lons) - 0.5],
       [Math.max(...lats) + 0.5, Math.max(...lons) + 0.5]],
      { duration: 0.8, padding: [20, 20] }
    )
  }, [events, map])
  return null
}

/* ── Spatial analysis: click handler + circle overlay ── */
function SpatialLayer({ events, radiusKm, onCircleChange, spatialCenter }) {
  useMapEvents({
    click(e) {
      const { lat, lng } = e.latlng
      const inside = eventsWithinRadius(events, lat, lng, radiusKm)
      onCircleChange({ lat, lng }, inside)
    },
  })

  if (!spatialCenter) return null

  return (
    <Circle
      center={[spatialCenter.lat, spatialCenter.lng]}
      radius={radiusKm * 1000}   // Leaflet uses metres
      pathOptions={{
        color: '#a78bfa',
        fillColor: '#7c3aed',
        fillOpacity: 0.08,
        weight: 2,
        dashArray: '6 4',
      }}
    />
  )
}

/* ── Cursor style when spatial mode is active ── */
function CursorStyle({ active }) {
  const map = useMap()
  useEffect(() => {
    map.getContainer().style.cursor = active ? 'crosshair' : ''
  }, [active, map])
  return null
}

/* ── Legend ── */
function Legend({ spatialMode }) {
  return (
    <div
      style={{ position: 'absolute', bottom: 24, right: 12, zIndex: 1000 }}
      className="bg-gray-900/90 text-gray-100 text-xs rounded px-3 py-2 flex flex-col gap-1 shadow-lg pointer-events-none"
    >
      <p className="font-semibold text-gray-300 mb-0.5">Magnitude</p>
      {[
        { color: '#ef4444', label: 'M ≥ 5' },
        { color: '#f97316', label: 'M 4 – 5' },
        { color: '#22c55e', label: 'M < 4' },
      ].map(({ color, label }) => (
        <div key={label} className="flex items-center gap-2">
          <span style={{ background: color }} className="inline-block w-3 h-3 rounded-full opacity-80" />
          {label}
        </div>
      ))}
      {spatialMode && (
        <div className="mt-1 pt-1 border-t border-gray-700 flex items-center gap-2">
          <span className="inline-block w-3 h-3 rounded-full bg-white opacity-90" />
          <span className="text-violet-300">In circle</span>
        </div>
      )}
    </div>
  )
}

/* ── Main component ── */
export default function EarthquakeMap({
  events,
  spatialMode,
  radiusKm,
  spatialCenter,
  onCircleChange,
}) {
  const highlightedIds = useRef(new Set())

  // Rebuild highlighted set whenever center/radius/events change
  if (spatialCenter) {
    const inside = eventsWithinRadius(events, spatialCenter.lat, spatialCenter.lng, radiusKm)
    highlightedIds.current = new Set(inside.map((e) => e.id))
  } else {
    highlightedIds.current = new Set()
  }

  return (
    <div className="relative w-full h-full min-h-[300px]">
      <MapContainer center={[37, -119]} zoom={5} className="w-full h-full">
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <FlyToBounds events={events} />
        <CursorStyle active={spatialMode} />

        {spatialMode && (
          <SpatialLayer
            events={events}
            radiusKm={radiusKm}
            onCircleChange={onCircleChange}
            spatialCenter={spatialCenter}
          />
        )}

        {events.map((ev) => {
          const highlighted = spatialMode && highlightedIds.current.has(ev.id)
          const style = markerStyle(ev.magnitude, highlighted)
          const time = ev.time
            ? new Date(ev.time).toUTCString().replace(' GMT', ' UTC')
            : 'Unknown'

          return (
            <CircleMarker
              key={ev.id}
              center={[ev.latitude, ev.longitude]}
              radius={style.radius}
              pathOptions={{
                color:       style.color,
                fillColor:   style.fillColor,
                fillOpacity: style.fillOpacity,
                weight:      style.weight,
              }}
            >
              <Popup>
                <div className="text-xs leading-5 min-w-[140px]">
                  <p className="font-bold text-sm mb-1">M {ev.magnitude?.toFixed(1) ?? '?'}</p>
                  <p><span className="text-gray-500">Depth: </span>{ev.depth != null ? `${ev.depth.toFixed(1)} km` : 'N/A'}</p>
                  <p><span className="text-gray-500">Time: </span>{time}</p>
                  <p><span className="text-gray-500">Lat/Lon: </span>{ev.latitude.toFixed(3)}, {ev.longitude.toFixed(3)}</p>
                  {highlighted && <p className="text-violet-500 font-semibold mt-1">● In selection</p>}
                </div>
              </Popup>
            </CircleMarker>
          )
        })}
      </MapContainer>

      <Legend spatialMode={spatialMode} />
    </div>
  )
}

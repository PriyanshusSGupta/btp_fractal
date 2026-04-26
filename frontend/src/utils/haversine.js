const EARTH_RADIUS_KM = 6371.0

/**
 * Haversine great-circle distance between two lat/lon points, in km.
 */
export function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (d) => (d * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a))
}

/**
 * Filter an array of { latitude, longitude, ... } events to those within
 * `radiusKm` of the given centre point.
 */
export function eventsWithinRadius(events, centerLat, centerLon, radiusKm) {
  return events.filter(
    (e) => haversineKm(centerLat, centerLon, e.latitude, e.longitude) <= radiusKm
  )
}

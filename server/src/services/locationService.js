/**
 * Location services: geocoding, distance and travel time.
 *
 * With GOOGLE_MAPS_API_KEY set (backend only – never sent to the browser):
 *   - Geocoding API for addresses
 *   - Routes API (computeRouteMatrix) for real travel times
 *   - Static Maps API (proxied through our server) for map images
 * Without a key (fallback, clearly labelled source:"estimate"):
 *   - geocoding from the built-in city list
 *   - straight-line (Haversine) distance
 *   - travel time = distance / average city speed (AVG_CITY_SPEED_KMH)
 */
const config = require('../config/env');
const CITIES = require('../data/cities');
const ApiError = require('../utils/ApiError');

const GOOGLE_BATCH = 25; // destinations per Routes API request

function isGoogleConfigured() {
  return Boolean(config.googleMapsApiKey);
}

function status() {
  return {
    provider: isGoogleConfigured() ? 'google' : 'estimate',
    googleConfigured: isGoogleConfigured(),
    travelMode: isGoogleConfigured() ? config.googleTravelMode : 'estimate',
    averageSpeedKmh: config.avgCitySpeedKmh,
    note: isGoogleConfigured()
      ? 'Distances and travel times come from Google Maps.'
      : 'Google Maps is not configured. Distances are straight-line estimates and travel times assume an average city speed.',
  };
}

/** Great-circle distance between two points in kilometres. */
function haversineKm(a, b) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function estimateTravel(origin, dest) {
  const km = haversineKm(origin, dest);
  const minutes = Math.max(1, Math.round((km / config.avgCitySpeedKmh) * 60));
  return { distanceKm: Math.round(km * 10) / 10, travelMinutes: minutes, source: 'estimate' };
}

function findCity(text) {
  if (!text) return null;
  const q = String(text).toLowerCase();
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const containsWord = (name) => new RegExp('\\b' + escape(name) + '\\b').test(q);
  // Prefer the longest matching name so "Navi Mumbai" wins over "Mumbai".
  const matches = CITIES.filter((c) => [c.name.toLowerCase(), ...(c.aliases || [])].some(containsWord)).sort(
    (a, b) => b.name.length - a.name.length
  );
  return matches[0] || null;
}

function listCities() {
  return CITIES.map(({ name, region, lat, lng }) => ({ name, region, lat, lng }));
}

async function googleGeocode(address) {
  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
  url.searchParams.set('address', address);
  url.searchParams.set('key', config.googleMapsApiKey);
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  const data = await res.json();
  if (data.status !== 'OK' || !data.results?.length) {
    return null;
  }
  const r = data.results[0];
  const cityComp = r.address_components.find((c) => c.types.includes('locality'));
  return {
    lat: r.geometry.location.lat,
    lng: r.geometry.location.lng,
    formattedAddress: r.formatted_address,
    city: cityComp ? cityComp.long_name : undefined,
    source: 'google',
  };
}

/** Address -> coordinates. Returns null if nothing could be found. */
async function geocode(address) {
  if (!address || !address.trim()) throw ApiError.badRequest('Address is required.');
  if (isGoogleConfigured()) {
    try {
      const result = await googleGeocode(address);
      if (result) return result;
    } catch (err) {
      console.warn('[location] Google geocoding failed, using city list fallback:', err.message);
    }
  }
  const city = findCity(address);
  if (!city) return null;
  return {
    lat: city.lat,
    lng: city.lng,
    formattedAddress: `${city.name}, ${city.region}`,
    city: city.name,
    source: 'city-list',
    approximate: true,
  };
}

function parseDurationSeconds(value) {
  // Routes API returns durations like "1234s".
  if (typeof value === 'string' && value.endsWith('s')) return Number.parseFloat(value);
  return Number(value) || 0;
}

async function googleRouteMatrix(origin, destinations) {
  const travelMode = config.googleTravelMode.toUpperCase();
  const body = {
    origins: [{ waypoint: { location: { latLng: { latitude: origin.lat, longitude: origin.lng } } } }],
    destinations: destinations.map((d) => ({
      waypoint: { location: { latLng: { latitude: d.lat, longitude: d.lng } } },
    })),
    travelMode,
  };
  const res = await fetch('https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': config.googleMapsApiKey,
      'X-Goog-FieldMask': 'originIndex,destinationIndex,duration,distanceMeters,condition',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`Routes API responded ${res.status}`);
  const elements = await res.json();
  const out = new Array(destinations.length).fill(null);
  for (const el of elements) {
    if (el.condition === 'ROUTE_EXISTS' && typeof el.destinationIndex === 'number') {
      out[el.destinationIndex] = {
        distanceKm: Math.round((el.distanceMeters / 1000) * 10) / 10,
        travelMinutes: Math.max(1, Math.round(parseDurationSeconds(el.duration) / 60)),
        source: 'google',
      };
    }
  }
  return out;
}

/**
 * Travel info from one origin to many destinations.
 * destinations: [{ lat, lng } | null]. Returns array aligned with input
 * (null where a destination has no coordinates).
 *
 * To control Google costs only the `googleLimit` nearest destinations (by
 * straight-line distance) are sent to Google; the rest keep the estimate.
 */
async function travelInfo(origin, destinations, { googleLimit = 25 } = {}) {
  if (!origin) return destinations.map(() => null);
  const results = destinations.map((d) => (d ? estimateTravel(origin, d) : null));

  if (!isGoogleConfigured()) return results;

  const nearest = results
    .map((r, i) => ({ r, i }))
    .filter((x) => x.r)
    .sort((a, b) => a.r.distanceKm - b.r.distanceKm)
    .slice(0, googleLimit);

  for (let start = 0; start < nearest.length; start += GOOGLE_BATCH) {
    const batch = nearest.slice(start, start + GOOGLE_BATCH);
    try {
      const google = await googleRouteMatrix(
        origin,
        batch.map((x) => destinations[x.i])
      );
      google.forEach((g, k) => {
        if (g) results[batch[k].i] = g;
      });
    } catch (err) {
      console.warn('[location] Google Routes API failed, keeping estimates:', err.message);
      break;
    }
  }
  return results;
}

/** Fetch a static map image from Google (server-side, so the key stays secret). */
async function staticMap({ center, markers = [], width = 640, height = 360 }) {
  if (!isGoogleConfigured()) {
    throw ApiError.unavailable('Map images need GOOGLE_MAPS_API_KEY to be configured on the server.');
  }
  const url = new URL('https://maps.googleapis.com/maps/api/staticmap');
  url.searchParams.set('size', `${Math.min(width, 640)}x${Math.min(height, 640)}`);
  url.searchParams.set('scale', '2');
  if (center) url.searchParams.set('center', `${center.lat},${center.lng}`);
  if (center) url.searchParams.append('markers', `color:0x424769|label:Y|${center.lat},${center.lng}`);
  markers.slice(0, 30).forEach((m) => url.searchParams.append('markers', `color:0xF9B17A|${m.lat},${m.lng}`));
  url.searchParams.set('key', config.googleMapsApiKey);
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!res.ok) throw ApiError.unavailable('Google Static Maps request failed.');
  return { contentType: res.headers.get('content-type') || 'image/png', buffer: Buffer.from(await res.arrayBuffer()) };
}

/** Convert a GeoJSON point to {lat,lng}. */
function geoToLatLng(geo) {
  if (!geo || !Array.isArray(geo.coordinates)) return null;
  return { lng: geo.coordinates[0], lat: geo.coordinates[1] };
}

function latLngToGeo(lat, lng) {
  return { type: 'Point', coordinates: [lng, lat] };
}

/**
 * Turn user input { address, city, lat, lng } into our stored location shape.
 * Coordinates win if given (e.g. from browser geolocation); otherwise we try to
 * geocode the address/city. If that fails we still save the text and warn.
 */
async function resolveLocationInput(input) {
  if (!input) return { location: undefined };
  const location = { address: input.address, city: input.city };
  if (typeof input.lat === 'number' && typeof input.lng === 'number') {
    location.geo = latLngToGeo(input.lat, input.lng);
    if (!location.city) location.city = findCity(input.address || '')?.name;
    return { location };
  }
  const query = [input.address, input.city].filter(Boolean).join(', ');
  if (!query) return { location };
  const found = await geocode(query);
  if (!found) {
    return {
      location,
      warning: 'We could not find coordinates for this location, so distance-based features will not work for it. Try a major city name or use your current location.',
    };
  }
  location.geo = latLngToGeo(found.lat, found.lng);
  location.city = location.city || found.city;
  return { location, approximate: Boolean(found.approximate), source: found.source };
}

module.exports = {
  resolveLocationInput,
  status,
  isGoogleConfigured,
  haversineKm,
  estimateTravel,
  findCity,
  listCities,
  geocode,
  travelInfo,
  staticMap,
  geoToLatLng,
  latLngToGeo,
};

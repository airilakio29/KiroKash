/**
 * Crawls food & drink places around a grid cell from OpenStreetMap (Overpass API).
 * Results are stored compactly; the client turns them into Explore cards with
 * normalizeOsmElement() in src/services/osmOverpassService.js.
 */

import { distanceMeters } from './geoCell.js';
import { CRAWLER_USER_AGENT } from './politeFetch.js';

// Public Overpass servers are often at capacity; overpass-api.de answers "busy"
// within ~1 s, so it goes first and the slower mirrors follow.
export const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];

export const MAX_PLACES_PER_CELL = 500;

// Only tags the client reads. Keeps each cell document well under 1 MiB.
const KEPT_TAGS = [
  'name', 'name:en', 'name:ms', 'brand', 'operator',
  'amenity', 'shop', 'cuisine',
  'study', 'workspace', 'internet_access', 'internet_access:fee', 'wifi',
  'halal', 'diet:halal', 'opening_hours',
  'addr:housenumber', 'addr:street', 'addr:suburb', 'addr:district',
  'addr:city', 'addr:postcode', 'addr:state'
];

/** A global bbox filter is cheaper for Overpass than around:radius. */
export function buildCellOverpassQuery({ south, west, north, east }) {
  return `[out:json][timeout:25][bbox:${south},${west},${north},${east}];
(
  nwr["amenity"~"^(cafe|restaurant|fast_food|ice_cream|food_court)$"]["name"];
  nwr["shop"~"^(bakery|pastry|confectionery|convenience|supermarket)$"]["name"];
);
out center tags 2000;`;
}

export function compactElement(el) {
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (lat == null || lon == null || !el.tags) return null;
  const tags = {};
  for (const key of KEPT_TAGS) {
    const value = el.tags[key];
    if (typeof value === 'string' && value.trim()) tags[key] = value.trim().slice(0, 160);
  }
  if (!tags.name && !tags['name:en'] && !tags['name:ms'] && !tags.brand) return null;
  return {
    type: el.type,
    id: el.id,
    lat: Number(Number(lat).toFixed(6)),
    lon: Number(Number(lon).toFixed(6)),
    tags
  };
}

/**
 * Fetches and compacts places inside `box`, nearest to (latitude, longitude) first.
 */
export async function crawlPlaces({
  latitude,
  longitude,
  box,
  fetchImpl = globalThis.fetch,
  endpoints = OVERPASS_ENDPOINTS,
  timeoutMs = 28000
}) {
  const query = buildCellOverpassQuery(box);
  let lastError = null;

  for (const endpoint of endpoints) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
          'User-Agent': CRAWLER_USER_AGENT
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal
      });
      if (!res.ok) {
        lastError = new Error(`Overpass HTTP ${res.status} at ${endpoint}`);
        continue;
      }
      const json = await res.json();
      if (!Array.isArray(json.elements)) {
        lastError = new Error(`Overpass returned no elements at ${endpoint}`);
        continue;
      }
      const elements = json.elements
        .map(compactElement)
        .filter(Boolean)
        .map((el) => ({ el, d: distanceMeters(latitude, longitude, el.lat, el.lon) }))
        .sort((a, b) => a.d - b.d)
        .slice(0, MAX_PLACES_PER_CELL)
        .map(({ el }) => el);
      return { elements, endpoint };
    } catch (err) {
      lastError = err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError || new Error('All Overpass endpoints failed');
}

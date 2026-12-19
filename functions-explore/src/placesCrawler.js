/**
 * Crawls food & drink places around a grid cell from OpenStreetMap (Overpass API).
 * Results are stored compactly; the client turns them into Explore cards with
 * normalizeOsmElement() in src/services/osmOverpassService.js.
 */

import { distanceMeters } from './geoCell.js';
import { CRAWLER_USER_AGENT } from './politeFetch.js';
import { KEPT_TAGS, MAX_PLACES_PER_CELL } from './placeShape.js';
import { fetchGeoapifyPlaces } from './geoapify.js';

export { MAX_PLACES_PER_CELL };

// Public Overpass servers are often at capacity; overpass-api.de answers "busy"
// within ~1 s, so it goes first and the slower mirrors follow.
export const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter'
];

/** A global bbox filter is cheaper for Overpass than around:radius. */
export function buildCellOverpassQuery({ south, west, north, east }) {
  return `[out:json][timeout:25][bbox:${south},${west},${north},${east}];
(
  nwr["amenity"~"^(cafe|restaurant|fast_food|food_court)$"]["name"];
);
out center tags 2000;`;
}

const ALLOWED_AMENITIES = new Set(['cafe', 'restaurant', 'fast_food', 'food_court']);
const EXCLUDED_SHOPS = new Set([
  'convenience',
  'supermarket',
  'general',
  'department_store',
  'kiosk',
  'mall',
  'bakery',
  'pastry',
  'confectionery',
  'ice_cream',
  'chocolate'
]);
const EXCLUDED_CUISINE_ONLY_RE = /^(dessert|desserts|ice_cream|gelato|pastry|bakery|confectionery|donut|doughnut|sweet|sweets|cake|biscuits|soya)(;(\s)*(dessert|desserts|ice_cream|gelato|pastry|bakery|confectionery|donut|doughnut|sweet|sweets|cake|biscuits|soya))*$/i;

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
  const shop = (tags.shop || '').toLowerCase();
  const amenity = (tags.amenity || '').toLowerCase();
  const cuisine = (tags.cuisine || '').trim().toLowerCase();
  if (EXCLUDED_SHOPS.has(shop) || !ALLOWED_AMENITIES.has(amenity)) return null;
  if (cuisine && EXCLUDED_CUISINE_ONLY_RE.test(cuisine)) return null;
  return {
    type: el.type,
    id: el.id,
    lat: Number(Number(lat).toFixed(6)),
    lon: Number(Number(lon).toFixed(6)),
    tags
  };
}

const sortNearest = (elements, latitude, longitude) =>
  elements
    .map((el) => ({ el, d: distanceMeters(latitude, longitude, el.lat, el.lon) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, MAX_PLACES_PER_CELL)
    .map(({ el }) => el);

/**
 * Fetches places inside `box`, nearest to (latitude, longitude) first.
 * Uses Geoapify (about 1 s) when a key is configured, otherwise or on failure
 * the public Overpass servers (20-100 s when busy).
 */
export async function crawlPlaces({
  latitude,
  longitude,
  box,
  geoapifyKey = null,
  fetchImpl = globalThis.fetch,
  endpoints = OVERPASS_ENDPOINTS,
  timeoutMs = 28000
}) {
  if (geoapifyKey) {
    try {
      const elements = await fetchGeoapifyPlaces({ apiKey: geoapifyKey, latitude, longitude, box, fetchImpl });
      if (elements.length > 0) {
        return { elements: sortNearest(elements, latitude, longitude), endpoint: 'geoapify' };
      }
      // An empty answer may be a sparse area or a data gap; let Overpass confirm.
    } catch (err) {
      console.warn(`[places] Geoapify failed, falling back to Overpass: ${err.message}`);
    }
  }
  return crawlPlacesFromOverpass({ latitude, longitude, box, fetchImpl, endpoints, timeoutMs });
}

async function crawlPlacesFromOverpass({ latitude, longitude, box, fetchImpl, endpoints, timeoutMs }) {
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
      const elements = sortNearest(json.elements.map(compactElement).filter(Boolean), latitude, longitude);
      return { elements, endpoint };
    } catch (err) {
      lastError = err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError || new Error('All Overpass endpoints failed');
}

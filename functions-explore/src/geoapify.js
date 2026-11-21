/**
 * Geoapify Places API source (fast, OpenStreetMap-based).
 * Free plan: 3,000 credits/day; 1 credit per 20 places, so one 500-place area
 * costs 25 credits. Requires attribution ("Powered by Geoapify") in the app.
 *
 * Features are converted to the same compact element shape the Overpass
 * crawler produces ({ type, id, lat, lon, tags }), so the client is unchanged.
 */

import { KEPT_TAGS, MAX_PLACES_PER_CELL } from './placeShape.js';

const GEOAPIFY_URL = 'https://api.geoapify.com/v2/places';

export const GEOAPIFY_CATEGORIES = [
  'catering.restaurant',
  'catering.cafe',
  'catering.fast_food',
  'catering.food_court',
  'catering.ice_cream',
  'commercial.food_and_drink.bakery',
  'commercial.food_and_drink.confectionery',
  'commercial.food_and_drink.ice_cream',
  'commercial.supermarket',
  'commercial.convenience'
];

const FOOD_AMENITIES = new Set(['cafe', 'restaurant', 'fast_food', 'ice_cream', 'food_court']);
const FOOD_SHOPS = new Set(['bakery', 'pastry', 'confectionery', 'convenience', 'supermarket']);

const OSM_TYPES = { n: 'node', w: 'way', r: 'relation', node: 'node', way: 'way', relation: 'relation' };

/** Maps Geoapify categories to the OSM amenity/shop tag the client understands. */
export function categoryToOsmTag(categories = []) {
  const has = (prefix) => categories.some((c) => c === prefix || c.startsWith(`${prefix}.`));
  if (has('catering.ice_cream') || has('catering.cafe.ice_cream') || has('commercial.food_and_drink.ice_cream')) {
    return { amenity: 'ice_cream' };
  }
  if (has('catering.restaurant')) return { amenity: 'restaurant' };
  if (has('catering.fast_food')) return { amenity: 'fast_food' };
  if (has('catering.food_court')) return { amenity: 'food_court' };
  if (has('catering.cafe')) return { amenity: 'cafe' };
  if (has('commercial.food_and_drink.bakery')) return { shop: 'bakery' };
  if (has('commercial.food_and_drink.confectionery')) return { shop: 'confectionery' };
  if (has('commercial.supermarket')) return { shop: 'supermarket' };
  if (has('commercial.convenience')) return { shop: 'convenience' };
  return {};
}

/** Converts one GeoJSON feature to a compact element, or null if unusable. */
export function featureToElement(feature) {
  const p = feature?.properties || {};
  const raw = p.datasource?.raw || {};
  const osmType = OSM_TYPES[String(raw.osm_type || '').toLowerCase()];
  const osmId = Number(raw.osm_id);
  const lat = Number(p.lat ?? feature?.geometry?.coordinates?.[1]);
  const lon = Number(p.lon ?? feature?.geometry?.coordinates?.[0]);
  // Skip anything without an OpenStreetMap id: the app links each place to OSM.
  if (!osmType || !Number.isFinite(osmId) || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;

  const merged = {
    ...categoryToOsmTag(p.categories),
    ...raw,
    name: raw.name || p.name,
    'addr:housenumber': raw['addr:housenumber'] || p.housenumber,
    'addr:street': raw['addr:street'] || p.street,
    'addr:suburb': raw['addr:suburb'] || p.suburb,
    'addr:district': raw['addr:district'] || p.district,
    'addr:city': raw['addr:city'] || p.city,
    'addr:postcode': raw['addr:postcode'] || p.postcode,
    'addr:state': raw['addr:state'] || p.state,
    opening_hours: raw.opening_hours || p.opening_hours,
    cuisine: raw.cuisine || p.catering?.cuisine
  };
  if (p.catering?.diet?.halal === true && !merged['diet:halal']) merged['diet:halal'] = 'yes';
  if (p.facilities?.internet_access === true && !merged.internet_access) merged.internet_access = 'yes';

  const tags = {};
  for (const key of KEPT_TAGS) {
    const value = merged[key];
    if (typeof value === 'string' && value.trim()) tags[key] = value.trim().slice(0, 160);
  }
  if (!tags.name && !tags['name:en'] && !tags['name:ms'] && !tags.brand) return null;
  // Same food types as the Overpass query (drops e.g. pharmacies tagged as supermarkets).
  if (!FOOD_AMENITIES.has(tags.amenity) && !FOOD_SHOPS.has(tags.shop)) return null;

  return {
    type: osmType,
    id: osmId,
    lat: Number(lat.toFixed(6)),
    lon: Number(lon.toFixed(6)),
    tags
  };
}

/**
 * Fetches up to 500 food places inside the box, nearest to the centre first.
 * Throws on any HTTP error (quota used up, bad key) so the caller can fall back.
 */
export async function fetchGeoapifyPlaces({
  apiKey,
  latitude,
  longitude,
  box,
  fetchImpl = globalThis.fetch,
  timeoutMs = 12000
}) {
  if (!apiKey) throw new Error('Geoapify key not configured');
  const params = new URLSearchParams({
    categories: GEOAPIFY_CATEGORIES.join(','),
    filter: `rect:${box.west},${box.south},${box.east},${box.north}`,
    bias: `proximity:${longitude},${latitude}`,
    limit: String(MAX_PLACES_PER_CELL),
    lang: 'en',
    apiKey
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetchImpl(`${GEOAPIFY_URL}?${params.toString()}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal
    });
    if (!res.ok) throw new Error(`Geoapify HTTP ${res.status}`);
    const json = await res.json();
    if (!Array.isArray(json.features)) throw new Error('Geoapify returned no features');
    const seen = new Set();
    const elements = [];
    for (const feature of json.features) {
      const el = featureToElement(feature);
      if (!el) continue;
      const key = `${el.type}/${el.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      elements.push(el);
    }
    return elements;
  } finally {
    clearTimeout(timer);
  }
}
